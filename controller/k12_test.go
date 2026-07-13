package controller

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
