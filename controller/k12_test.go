package controller

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestK12WorkerTargetMapsAllowlistedPrefix(t *testing.T) {
	t.Setenv("K12_WORKER_URL", "http://worker.internal:8796/base/")
	t.Setenv("K12_INTERNAL_TOKEN", "test-token")

	target, err := k12WorkerTarget("/api/k12/tasks/task-1", "limit=20")
	require.NoError(t, err)
	assert.Equal(t, "http://worker.internal:8796/base/api/tasks/task-1?limit=20", target.String())

	health, err := k12WorkerTarget("/api/k12/status", "")
	require.NoError(t, err)
	assert.Equal(t, "/base/api/health", health.Path)
}

func TestK12WorkerTargetRequiresConfiguration(t *testing.T) {
	t.Setenv("K12_WORKER_URL", "")
	t.Setenv("K12_INTERNAL_TOKEN", "")

	_, err := k12WorkerTarget("/api/k12/status", "")
	require.ErrorContains(t, err, "not configured")
}

func TestProxyK12WorkerInjectsInternalTokenAndFiltersHeaders(t *testing.T) {
	worker := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "Bearer internal-secret", r.Header.Get("Authorization"))
		assert.Equal(t, "/api/tasks/task-1/retry", r.URL.Path)
		assert.Equal(t, "yes", r.URL.Query().Get("force"))
		body, err := io.ReadAll(r.Body)
		require.NoError(t, err)
		assert.JSONEq(t, `{"reason":"test"}`, string(body))
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Worker-Secret", "must-not-pass")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer worker.Close()

	t.Setenv("K12_WORKER_URL", worker.URL)
	t.Setenv("K12_INTERNAL_TOKEN", "internal-secret")
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.POST("/api/k12/tasks/:id/retry", ProxyK12Worker)

	request := httptest.NewRequest(http.MethodPost, "/api/k12/tasks/task-1/retry?force=yes", strings.NewReader(`{"reason":"test"}`))
	request.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	engine.ServeHTTP(recorder, request)

	assert.Equal(t, http.StatusCreated, recorder.Code)
	assert.JSONEq(t, `{"ok":true}`, recorder.Body.String())
	assert.Empty(t, recorder.Header().Get("X-Worker-Secret"))
}

func TestImportK12TaskCredentialCreatesAndUpdatesChannel(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.Channel{}, &model.Ability{}))
	previousDB := model.DB
	model.DB = db
	t.Cleanup(func() {
		model.DB = previousDB
	})

	accessToken := "synthetic-access-token-one"
	worker := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "Bearer internal-secret", r.Header.Get("Authorization"))
		assert.Equal(t, "/api/tasks/task-closure/credential", r.URL.Path)
		w.Header().Set("Content-Type", "application/json")
		require.NoError(t, json.NewEncoder(w).Encode(map[string]any{
			"credential": map[string]any{
				"access_token": accessToken,
				"account_id":   "account-closure",
				"email":        "closure@example.com",
				"type":         "codex",
			},
		}))
	}))
	defer worker.Close()

	t.Setenv("K12_WORKER_URL", worker.URL)
	t.Setenv("K12_INTERNAL_TOKEN", "internal-secret")
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.POST("/api/k12/tasks/:id/import-channel", func(c *gin.Context) {
		c.Set("id", 1)
		c.Set("role", common.RoleRootUser)
		ImportK12TaskCredential(c)
	})

	invoke := func() struct {
		Success bool `json:"success"`
		Data    struct {
			Created int `json:"created"`
			Updated int `json:"updated"`
		} `json:"data"`
	} {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodPost, "/api/k12/tasks/task-closure/import-channel", nil)
		engine.ServeHTTP(recorder, request)
		require.Equal(t, http.StatusOK, recorder.Code)
		var response struct {
			Success bool `json:"success"`
			Data    struct {
				Created int `json:"created"`
				Updated int `json:"updated"`
			} `json:"data"`
		}
		require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &response))
		return response
	}

	created := invoke()
	assert.True(t, created.Success)
	assert.Equal(t, 1, created.Data.Created)
	assert.Equal(t, 0, created.Data.Updated)

	var channel model.Channel
	require.NoError(t, db.First(&channel).Error)
	require.NotNil(t, channel.Tag)
	assert.Equal(t, "k12", *channel.Tag)
	var abilityCount int64
	require.NoError(t, db.Model(&model.Ability{}).Where("channel_id = ?", channel.Id).Count(&abilityCount).Error)
	assert.Positive(t, abilityCount)

	accessToken = "synthetic-access-token-two"
	updated := invoke()
	assert.True(t, updated.Success)
	assert.Equal(t, 0, updated.Data.Created)
	assert.Equal(t, 1, updated.Data.Updated)

	var channelCount int64
	require.NoError(t, db.Model(&model.Channel{}).Count(&channelCount).Error)
	assert.EqualValues(t, 1, channelCount)
	require.NoError(t, db.First(&channel, channel.Id).Error)
	var key struct {
		AccessToken string `json:"access_token"`
	}
	require.NoError(t, json.Unmarshal([]byte(channel.Key), &key))
	assert.Equal(t, accessToken, key.AccessToken)
}

func TestImportK12TaskCredentialRejectsAdminWithoutSensitivePermission(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.POST("/api/k12/tasks/:id/import-channel", func(c *gin.Context) {
		c.Set("id", 2)
		c.Set("role", common.RoleAdminUser)
		ImportK12TaskCredential(c)
	})

	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/k12/tasks/task-closure/import-channel", nil)
	engine.ServeHTTP(recorder, request)
	assert.Equal(t, http.StatusForbidden, recorder.Code)
}
