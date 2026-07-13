package service

import (
	"encoding/base64"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestNormalizeCodexCredentialImportRecordUsesJWTClaims(t *testing.T) {
	expiresAt := time.Date(2026, time.July, 14, 12, 0, 0, 0, time.UTC)
	accessToken := codexImportTestJWT(t, map[string]any{
		"email": "member@example.com",
		"exp":   expiresAt.Unix(),
		"https://api.openai.com/auth": map[string]any{
			"chatgpt_account_id": "account-from-jwt",
		},
	})

	credential, err := normalizeCodexCredentialImportRecord(CodexCredentialImportRecord{
		AccessToken: accessToken,
	})

	require.NoError(t, err)
	assert.Equal(t, "account-from-jwt", credential.key.AccountID)
	assert.Equal(t, "member@example.com", credential.key.Email)
	assert.Equal(t, expiresAt.Format(time.RFC3339), credential.key.Expired)
	assert.Equal(t, "codex", credential.key.Type)
}

func TestImportCodexCredentialsIsIdempotentAndRepairsAutoDisabledChannel(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.Channel{}, &model.Ability{}))

	previousDB := model.DB
	model.DB = db
	t.Cleanup(func() {
		model.DB = previousDB
	})

	firstToken := codexImportTestJWT(t, map[string]any{
		"email": "owner@example.com",
		"exp":   time.Now().Add(time.Hour).Unix(),
	})
	request := CodexCredentialImportRequest{
		Credentials: []CodexCredentialImportRecord{
			{
				AccessToken:  firstToken,
				RefreshToken: "refresh-one",
				AccountID:    "account-123",
				Email:        "owner@example.com",
			},
			{},
		},
		Options: CodexCredentialImportOptions{
			Models:          "gpt-5.3-codex",
			TestModel:       "gpt-5.3-codex",
			DuplicatePolicy: CodexCredentialDuplicateSkip,
		},
	}

	created, err := ImportCodexCredentials(request)
	require.NoError(t, err)
	assert.Equal(t, 1, created.Created)
	assert.Equal(t, 1, created.Invalid)
	assert.Len(t, created.Errors, 1)

	var channel model.Channel
	require.NoError(t, db.First(&channel).Error)
	assert.Equal(t, common.ChannelStatusEnabled, channel.Status)
	assert.Equal(t, "K12 Codex owner@example.com", channel.Name)
	assert.Equal(t, "default", channel.Group)
	require.NotNil(t, channel.Tag)
	assert.Equal(t, "k12", *channel.Tag)

	key, err := parseCodexOAuthKey(channel.Key)
	require.NoError(t, err)
	assert.Equal(t, "account-123", key.AccountID)
	assert.Equal(t, "refresh-one", key.RefreshToken)

	var ability model.Ability
	require.NoError(t, db.First(&ability, "channel_id = ?", channel.Id).Error)
	assert.True(t, ability.Enabled)

	skipped, err := ImportCodexCredentials(request)
	require.NoError(t, err)
	assert.Equal(t, 0, skipped.Created)
	assert.Equal(t, 1, skipped.Skipped)

	require.NoError(t, db.Model(&model.Channel{}).Where("id = ?", channel.Id).Update("status", common.ChannelStatusAutoDisabled).Error)
	require.NoError(t, db.Model(&model.Ability{}).Where("channel_id = ?", channel.Id).Update("enabled", false).Error)

	request.Options.DuplicatePolicy = CodexCredentialDuplicateUpdate
	request.Credentials = []CodexCredentialImportRecord{{
		AccessToken:  "updated-access-token",
		RefreshToken: "refresh-two",
		AccountID:    "account-123",
		Email:        "owner@example.com",
	}}
	updated, err := ImportCodexCredentials(request)
	require.NoError(t, err)
	assert.Equal(t, 1, updated.Updated)

	require.NoError(t, db.First(&channel, channel.Id).Error)
	assert.Equal(t, common.ChannelStatusEnabled, channel.Status)
	key, err = parseCodexOAuthKey(channel.Key)
	require.NoError(t, err)
	assert.Equal(t, "updated-access-token", key.AccessToken)
	assert.Equal(t, "refresh-two", key.RefreshToken)
	require.NoError(t, db.First(&ability, "channel_id = ?", channel.Id).Error)
	assert.True(t, ability.Enabled)
}

func codexImportTestJWT(t *testing.T, claims map[string]any) string {
	t.Helper()
	payload, err := common.Marshal(claims)
	require.NoError(t, err)
	return "header." + base64.RawURLEncoding.EncodeToString(payload) + ".signature"
}
