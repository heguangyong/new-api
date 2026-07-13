package service

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
)

const MaxCodexCredentialImportRecords = 1000

const (
	CodexCredentialDuplicateSkip   = "skip"
	CodexCredentialDuplicateUpdate = "update"
)

type CodexCredentialImportRecord struct {
	IDToken      string `json:"id_token,omitempty"`
	AccessToken  string `json:"access_token,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`

	AccountID        string `json:"account_id,omitempty"`
	ChatGPTAccountID string `json:"chatgpt_account_id,omitempty"`
	LastRefresh      string `json:"last_refresh,omitempty"`
	Email            string `json:"email,omitempty"`
	Type             string `json:"type,omitempty"`
	Expired          string `json:"expired,omitempty"`
	ExpiresAt        any    `json:"expires_at,omitempty"`
	Disabled         bool   `json:"disabled,omitempty"`
}

type CodexCredentialImportOptions struct {
	NamePrefix      string `json:"name_prefix,omitempty"`
	Group           string `json:"group,omitempty"`
	Tag             string `json:"tag,omitempty"`
	Models          string `json:"models,omitempty"`
	TestModel       string `json:"test_model,omitempty"`
	DuplicatePolicy string `json:"duplicate_policy,omitempty"`
	Source          string `json:"-"`
}

type CodexCredentialImportRequest struct {
	Credentials []CodexCredentialImportRecord `json:"credentials"`
	Options     CodexCredentialImportOptions  `json:"options"`
}

type CodexCredentialImportItemError struct {
	Index   int    `json:"index"`
	Message string `json:"message"`
}

type CodexCredentialImportResult struct {
	Created int                              `json:"created"`
	Updated int                              `json:"updated"`
	Skipped int                              `json:"skipped"`
	Invalid int                              `json:"invalid"`
	Errors  []CodexCredentialImportItemError `json:"errors,omitempty"`
}

type normalizedCodexCredential struct {
	key      CodexOAuthKey
	disabled bool
}

func ImportCodexCredentials(request CodexCredentialImportRequest) (*CodexCredentialImportResult, error) {
	if len(request.Credentials) == 0 {
		return nil, errors.New("credentials cannot be empty")
	}
	if len(request.Credentials) > MaxCodexCredentialImportRecords {
		return nil, fmt.Errorf("too many credentials: maximum is %d", MaxCodexCredentialImportRecords)
	}

	options, err := normalizeCodexCredentialImportOptions(request.Options)
	if err != nil {
		return nil, err
	}

	result := &CodexCredentialImportResult{}
	normalized := make([]normalizedCodexCredential, 0, len(request.Credentials))
	seen := make(map[string]struct{}, len(request.Credentials))
	for index, record := range request.Credentials {
		credential, err := normalizeCodexCredentialImportRecord(record)
		if err != nil {
			result.Invalid++
			result.Errors = append(result.Errors, CodexCredentialImportItemError{Index: index, Message: err.Error()})
			continue
		}
		identity := strings.ToLower(credential.key.AccountID)
		if _, exists := seen[identity]; exists {
			result.Skipped++
			continue
		}
		seen[identity] = struct{}{}
		normalized = append(normalized, credential)
	}

	if len(normalized) == 0 {
		return result, nil
	}

	var existingChannels []*model.Channel
	if err := model.DB.
		Select("id", "name", "key", "status", "other_info").
		Where("type = ?", constant.ChannelTypeCodex).
		Find(&existingChannels).Error; err != nil {
		return nil, err
	}
	existingByAccountID := make(map[string]*model.Channel, len(existingChannels))
	for _, channel := range existingChannels {
		if channel == nil {
			continue
		}
		key, err := parseCodexOAuthKey(channel.Key)
		if err != nil || strings.TrimSpace(key.AccountID) == "" {
			continue
		}
		existingByAccountID[strings.ToLower(strings.TrimSpace(key.AccountID))] = channel
	}

	tx := model.DB.Begin()
	if tx.Error != nil {
		return nil, tx.Error
	}
	defer func() {
		if recovered := recover(); recovered != nil {
			tx.Rollback()
			panic(recovered)
		}
	}()

	now := time.Now().UTC()
	for _, credential := range normalized {
		encoded, err := common.Marshal(&credential.key)
		if err != nil {
			tx.Rollback()
			return nil, err
		}

		identity := strings.ToLower(credential.key.AccountID)
		if existing, exists := existingByAccountID[identity]; exists {
			if options.DuplicatePolicy == CodexCredentialDuplicateSkip {
				result.Skipped++
				continue
			}

			status := existing.Status
			if credential.disabled {
				status = common.ChannelStatusManuallyDisabled
			} else if status == common.ChannelStatusAutoDisabled {
				status = common.ChannelStatusEnabled
			}
			updates := map[string]any{
				"key":        string(encoded),
				"status":     status,
				"other_info": codexCredentialImportMetadata(existing.OtherInfo, options.Source, now),
			}
			if err := tx.Model(&model.Channel{}).Where("id = ?", existing.Id).Updates(updates).Error; err != nil {
				tx.Rollback()
				return nil, err
			}
			if status != existing.Status {
				if err := tx.Model(&model.Ability{}).
					Where("channel_id = ?", existing.Id).
					Update("enabled", status == common.ChannelStatusEnabled).Error; err != nil {
					tx.Rollback()
					return nil, err
				}
			}
			result.Updated++
			continue
		}

		status := common.ChannelStatusEnabled
		if credential.disabled {
			status = common.ChannelStatusManuallyDisabled
		}
		weight := uint(0)
		priority := int64(0)
		autoBan := 1
		tag := options.Tag
		channel := model.Channel{
			Type:        constant.ChannelTypeCodex,
			Key:         string(encoded),
			Status:      status,
			Name:        codexCredentialChannelName(options.NamePrefix, credential.key),
			Weight:      &weight,
			CreatedTime: now.Unix(),
			Models:      options.Models,
			Group:       options.Group,
			Priority:    &priority,
			AutoBan:     &autoBan,
			Tag:         &tag,
			OtherInfo:   codexCredentialImportMetadata("", options.Source, now),
		}
		if options.TestModel != "" {
			testModel := options.TestModel
			channel.TestModel = &testModel
		}
		if err := tx.Create(&channel).Error; err != nil {
			tx.Rollback()
			return nil, err
		}
		if err := channel.AddAbilities(tx); err != nil {
			tx.Rollback()
			return nil, err
		}
		existingByAccountID[identity] = &channel
		result.Created++
	}

	if err := tx.Commit().Error; err != nil {
		return nil, err
	}
	return result, nil
}

func normalizeCodexCredentialImportOptions(options CodexCredentialImportOptions) (CodexCredentialImportOptions, error) {
	options.NamePrefix = strings.TrimSpace(options.NamePrefix)
	if options.NamePrefix == "" {
		options.NamePrefix = "K12 Codex"
	}
	if len(options.NamePrefix) > 80 {
		return options, errors.New("name_prefix is too long")
	}
	options.Group = strings.TrimSpace(options.Group)
	if options.Group == "" {
		options.Group = "default"
	}
	if len(options.Group) > 64 {
		return options, errors.New("group is too long")
	}
	options.Tag = strings.TrimSpace(options.Tag)
	if options.Tag == "" {
		options.Tag = "k12"
	}
	if len(options.Tag) > 64 {
		return options, errors.New("tag is too long")
	}
	options.Models = strings.TrimSpace(options.Models)
	if options.Models == "" {
		return options, errors.New("models cannot be empty")
	}
	options.TestModel = strings.TrimSpace(options.TestModel)
	options.DuplicatePolicy = strings.ToLower(strings.TrimSpace(options.DuplicatePolicy))
	if options.DuplicatePolicy == "" {
		options.DuplicatePolicy = CodexCredentialDuplicateSkip
	}
	if options.DuplicatePolicy != CodexCredentialDuplicateSkip && options.DuplicatePolicy != CodexCredentialDuplicateUpdate {
		return options, errors.New("duplicate_policy must be skip or update")
	}
	options.Source = strings.TrimSpace(options.Source)
	if options.Source == "" {
		options.Source = "k12"
	}
	return options, nil
}

func normalizeCodexCredentialImportRecord(record CodexCredentialImportRecord) (normalizedCodexCredential, error) {
	credential := normalizedCodexCredential{disabled: record.Disabled}
	credential.key.IDToken = strings.TrimSpace(record.IDToken)
	credential.key.AccessToken = strings.TrimSpace(record.AccessToken)
	credential.key.RefreshToken = strings.TrimSpace(record.RefreshToken)
	credential.key.AccountID = strings.TrimSpace(record.AccountID)
	if credential.key.AccountID == "" {
		credential.key.AccountID = strings.TrimSpace(record.ChatGPTAccountID)
	}
	credential.key.LastRefresh = normalizeCodexCredentialTime(record.LastRefresh)
	credential.key.Email = strings.TrimSpace(record.Email)
	credential.key.Type = strings.TrimSpace(record.Type)
	if credential.key.Type == "" {
		credential.key.Type = "codex"
	}
	credential.key.Expired = normalizeCodexCredentialTime(record.Expired)
	if credential.key.Expired == "" {
		credential.key.Expired = normalizeCodexCredentialExpiration(record.ExpiresAt)
	}

	if credential.key.AccessToken == "" {
		return credential, errors.New("access_token is required")
	}
	if len(credential.key.AccessToken) > 256*1024 || len(credential.key.RefreshToken) > 256*1024 || len(credential.key.IDToken) > 256*1024 {
		return credential, errors.New("credential token is too large")
	}
	if credential.key.AccountID == "" {
		if accountID, ok := ExtractCodexAccountIDFromJWT(credential.key.AccessToken); ok {
			credential.key.AccountID = accountID
		}
	}
	if credential.key.AccountID == "" {
		return credential, errors.New("account_id is required")
	}
	if credential.key.Email == "" {
		if email, ok := ExtractEmailFromJWT(credential.key.AccessToken); ok {
			credential.key.Email = email
		}
	}
	if credential.key.Expired == "" {
		if expiration, ok := ExtractExpirationFromJWT(credential.key.AccessToken); ok {
			credential.key.Expired = expiration.Format(time.RFC3339)
		}
	}
	return credential, nil
}

func normalizeCodexCredentialTime(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	parsed, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		return ""
	}
	return parsed.UTC().Format(time.RFC3339)
}

func normalizeCodexCredentialExpiration(raw any) string {
	var seconds int64
	switch value := raw.(type) {
	case float64:
		seconds = int64(value)
	case float32:
		seconds = int64(value)
	case int:
		seconds = int64(value)
	case int64:
		seconds = value
	case string:
		if normalized := normalizeCodexCredentialTime(value); normalized != "" {
			return normalized
		}
		parsed, err := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
		if err == nil {
			seconds = parsed
		}
	}
	if seconds <= 0 {
		return ""
	}
	if seconds > 1_000_000_000_000 {
		seconds /= 1000
	}
	return time.Unix(seconds, 0).UTC().Format(time.RFC3339)
}

func codexCredentialChannelName(prefix string, key CodexOAuthKey) string {
	identity := strings.TrimSpace(key.Email)
	if identity == "" {
		identity = key.AccountID
		if len(identity) > 12 {
			identity = identity[len(identity)-12:]
		}
	}
	name := strings.TrimSpace(prefix + " " + identity)
	if len(name) > 120 {
		name = name[:120]
	}
	return name
}

func codexCredentialImportMetadata(raw string, source string, importedAt time.Time) string {
	metadata := make(map[string]any)
	if strings.TrimSpace(raw) != "" {
		_ = common.Unmarshal([]byte(raw), &metadata)
	}
	metadata["credential_source"] = source
	metadata["credential_imported_at"] = importedAt.Format(time.RFC3339)
	encoded, err := common.Marshal(metadata)
	if err != nil {
		return raw
	}
	return string(encoded)
}
