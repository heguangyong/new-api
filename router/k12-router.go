package router

import (
	"net/http"

	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service/authz"
	"github.com/gin-gonic/gin"
)

func registerK12Routes(apiRouter *gin.RouterGroup) {
	k12Route := apiRouter.Group("/k12")
	k12Route.Use(middleware.AdminAuth())

	for _, route := range k12PermissionRoutes {
		k12Route.Handle(
			route.method,
			route.path,
			middleware.RequirePermission(route.permission),
			route.handler,
		)
	}
}

var k12PermissionRoutes = []permissionRoute{
	{method: http.MethodGet, path: "/status", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/readiness", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/summary", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/config", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodPatch, path: "/config", permission: authz.K12SensitiveWrite, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/config", permission: authz.K12SensitiveWrite, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/emails", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/emails/import", permission: authz.K12Write, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/emails/delete", permission: authz.K12Write, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/emails/split", permission: authz.K12Write, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/emails/reconcile", permission: authz.K12Write, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/emails/check-at", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodDelete, path: "/emails/:id", permission: authz.K12Write, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/tasks", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/repair-at", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/check-at", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/clear-failed", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/tasks/:id", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodDelete, path: "/tasks/:id", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/:id/cancel", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/:id/retry", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/:id/check-at", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/:id/otp", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/tasks/:id/import-channel", permission: authz.K12SensitiveWrite, handler: controller.ImportK12TaskCredential},
	{method: http.MethodGet, path: "/sub2api/refill/status", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/sub2api/refill/history", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/sub2api/refill/start", permission: authz.K12Operate, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/smsbower/account", permission: authz.K12Read, handler: controller.ProxyK12Worker},
	{method: http.MethodGet, path: "/data/export", permission: authz.K12SensitiveWrite, handler: controller.ProxyK12Worker},
	{method: http.MethodPost, path: "/data/import", permission: authz.K12SensitiveWrite, handler: controller.ProxyK12Worker},
}
