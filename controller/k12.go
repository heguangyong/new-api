package controller

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/channel/codex"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/service/authz"
	"github.com/gin-gonic/gin"
)

const k12MaxResponseBytes = 32 << 20
const k12MaxRequestBytes = 32 << 20

var k12HTTPClient = &http.Client{
	Timeout: k12WorkerTimeout(),
	CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

func k12WorkerTimeout() time.Duration {
	value := strings.TrimSpace(os.Getenv("K12_WORKER_TIMEOUT"))
	if value == "" {
		return 10 * time.Minute
	}
	duration, err := time.ParseDuration(value)
	if err != nil || duration <= 0 {
		return 10 * time.Minute
	}
	return duration
}

func k12WorkerTarget(requestPath, rawQuery string) (*url.URL, error) {
	base := strings.TrimSpace(os.Getenv("K12_WORKER_URL"))
	token := strings.TrimSpace(os.Getenv("K12_INTERNAL_TOKEN"))
	if base == "" || token == "" {
		return nil, errors.New("K12 worker is not configured")
	}

	target, err := url.Parse(base)
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.Host == "" {
		return nil, errors.New("K12_WORKER_URL is invalid")
	}

	suffix := strings.TrimPrefix(requestPath, "/api/k12")
	if suffix == "/status" {
		suffix = "/health"
	}
	target.Path = strings.TrimRight(target.Path, "/") + "/api" + suffix
	target.RawQuery = rawQuery
	return target, nil
}

func writeK12ProxyError(c *gin.Context, status int, message string) {
	c.JSON(status, gin.H{
		"success": false,
		"error":   message,
	})
}

func ProxyK12Worker(c *gin.Context) {
	target, err := k12WorkerTarget(c.Request.URL.Path, c.Request.URL.RawQuery)
	if err != nil {
		writeK12ProxyError(c, http.StatusServiceUnavailable, err.Error())
		return
	}

	var requestBody io.Reader
	if c.Request.Body != nil {
		body, readErr := io.ReadAll(io.LimitReader(c.Request.Body, k12MaxRequestBytes+1))
		if readErr != nil {
			writeK12ProxyError(c, http.StatusBadRequest, "failed to read K12 request body")
			return
		}
		if len(body) > k12MaxRequestBytes {
			writeK12ProxyError(c, http.StatusRequestEntityTooLarge, "K12 request exceeds 32 MiB limit")
			return
		}
		requestBody = bytes.NewReader(body)
	}

	request, err := http.NewRequestWithContext(
		c.Request.Context(),
		c.Request.Method,
		target.String(),
		requestBody,
	)
	if err != nil {
		writeK12ProxyError(c, http.StatusInternalServerError, "failed to create K12 worker request")
		return
	}
	request.Header.Set("Authorization", "Bearer "+strings.TrimSpace(os.Getenv("K12_INTERNAL_TOKEN")))
	request.Header.Set("Accept", c.GetHeader("Accept"))
	if contentType := c.GetHeader("Content-Type"); contentType != "" {
		request.Header.Set("Content-Type", contentType)
	}

	response, err := k12HTTPClient.Do(request)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			writeK12ProxyError(c, http.StatusGatewayTimeout, "K12 worker request timed out")
			return
		}
		writeK12ProxyError(c, http.StatusBadGateway, "K12 worker is unavailable")
		return
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, k12MaxResponseBytes+1))
	if err != nil {
		writeK12ProxyError(c, http.StatusBadGateway, "failed to read K12 worker response")
		return
	}
	if len(body) > k12MaxResponseBytes {
		writeK12ProxyError(c, http.StatusBadGateway, "K12 worker response exceeds 32 MiB limit")
		return
	}

	if contentType := response.Header.Get("Content-Type"); contentType != "" {
		c.Header("Content-Type", contentType)
	}
	if disposition := response.Header.Get("Content-Disposition"); disposition != "" {
		c.Header("Content-Disposition", disposition)
	}
	c.Header("X-Content-Type-Options", "nosniff")
	c.Status(response.StatusCode)
	_, _ = c.Writer.Write(body)
}

func ImportK12TaskCredential(c *gin.Context) {
	if !authz.Can(c.GetInt("id"), c.GetInt("role"), authz.ChannelSensitiveWrite) {
		writeK12ProxyError(c, http.StatusForbidden, "channel sensitive-write permission is required")
		return
	}

	taskID := c.Param("id")
	target, err := k12WorkerTarget("/api/k12/tasks/"+url.PathEscape(taskID)+"/credential", "")
	if err != nil {
		writeK12ProxyError(c, http.StatusServiceUnavailable, err.Error())
		return
	}
	request, err := http.NewRequestWithContext(c.Request.Context(), http.MethodGet, target.String(), nil)
	if err != nil {
		writeK12ProxyError(c, http.StatusInternalServerError, "failed to create K12 credential request")
		return
	}
	request.Header.Set("Authorization", "Bearer "+strings.TrimSpace(os.Getenv("K12_INTERNAL_TOKEN")))
	response, err := k12HTTPClient.Do(request)
	if err != nil {
		writeK12ProxyError(c, http.StatusBadGateway, "K12 worker is unavailable")
		return
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		writeK12ProxyError(c, response.StatusCode, fmt.Sprintf("K12 worker credential request failed with status %d", response.StatusCode))
		return
	}

	payload := struct {
		Credential service.CodexCredentialImportRecord `json:"credential"`
	}{}
	decoder := json.NewDecoder(io.LimitReader(response.Body, 1<<20))
	if err := decoder.Decode(&payload); err != nil {
		writeK12ProxyError(c, http.StatusBadGateway, "K12 worker returned an invalid credential")
		return
	}

	result, err := service.ImportCodexCredentials(service.CodexCredentialImportRequest{
		Credentials: []service.CodexCredentialImportRecord{payload.Credential},
		Options: service.CodexCredentialImportOptions{
			NamePrefix:      "K12 Codex",
			Group:           "default",
			Tag:             "k12",
			Models:          strings.Join(codex.ModelList, ","),
			TestModel:       "gpt-5.3-codex",
			DuplicatePolicy: service.CodexCredentialDuplicateUpdate,
			Source:          "k12-worker",
		},
	})
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if result.Created > 0 || result.Updated > 0 {
		model.InitChannelCache()
		service.ResetProxyClientCache()
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": fmt.Sprintf("created %d, updated %d, skipped %d, invalid %d", result.Created, result.Updated, result.Skipped, result.Invalid),
		"data":    result,
	})
}
