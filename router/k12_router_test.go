package router

import (
	"net/http"
	"reflect"
	"testing"

	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/service/authz"
	"github.com/stretchr/testify/assert"
)

func TestK12RoutesUseScopedPermissions(t *testing.T) {
	assertK12RoutePermission(t, http.MethodGet, "/readiness", authz.K12Read)
	assertK12RoutePermission(t, http.MethodGet, "/tasks", authz.K12Read)
	assertK12RoutePermission(t, http.MethodPost, "/tasks", authz.K12Operate)
	assertK12RoutePermission(t, http.MethodPost, "/emails/import", authz.K12Write)
	assertK12RoutePermission(t, http.MethodPatch, "/config", authz.K12SensitiveWrite)
	assertK12RoutePermission(t, http.MethodGet, "/data/export", authz.K12SensitiveWrite)
}

func TestK12RoutesOnlyUseProxyHandler(t *testing.T) {
	for _, route := range k12PermissionRoutes {
		if route.path == "/tasks/:id/import-channel" {
			assert.Equal(t, handlerPointer(controller.ImportK12TaskCredential), handlerPointer(route.handler))
			continue
		}
		assert.Equal(t, handlerPointer(controller.ProxyK12Worker), handlerPointer(route.handler), route.path)
	}
}

func assertK12RoutePermission(t *testing.T, method, path string, permission authz.Permission) {
	t.Helper()
	for _, route := range k12PermissionRoutes {
		if route.method == method && route.path == path {
			assert.Equal(t, permission, route.permission)
			return
		}
	}
	t.Fatalf("route %s %s not found", method, path)
}

func handlerPointer(handler any) uintptr {
	return reflect.ValueOf(handler).Pointer()
}
