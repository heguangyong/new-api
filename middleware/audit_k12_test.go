package middleware

import "testing"

func TestK12WriteRoutesHaveSemanticAuditActions(t *testing.T) {
	expected := map[string]string{
		"PATCH /api/k12/config":                  "k12.config_update",
		"POST /api/k12/config":                   "k12.config_update",
		"POST /api/k12/emails/import":            "k12.emails_import",
		"POST /api/k12/emails/delete":            "k12.emails_delete",
		"POST /api/k12/emails/split":             "k12.emails_split",
		"POST /api/k12/emails/reconcile":         "k12.emails_reconcile",
		"POST /api/k12/emails/check-at":          "k12.emails_check_at",
		"DELETE /api/k12/emails/:id":             "k12.email_delete",
		"POST /api/k12/tasks":                    "k12.task_create",
		"POST /api/k12/tasks/repair-at":          "k12.tasks_repair_at",
		"POST /api/k12/tasks/check-at":           "k12.tasks_check_at",
		"POST /api/k12/tasks/clear-failed":       "k12.tasks_clear_failed",
		"DELETE /api/k12/tasks/:id":              "k12.task_delete",
		"POST /api/k12/tasks/:id/cancel":         "k12.task_cancel",
		"POST /api/k12/tasks/:id/retry":          "k12.task_retry",
		"POST /api/k12/tasks/:id/check-at":       "k12.task_check_at",
		"POST /api/k12/tasks/:id/otp":            "k12.task_otp",
		"POST /api/k12/tasks/:id/import-channel": "k12.task_import_channel",
		"POST /api/k12/sub2api/refill/start":     "k12.refill_start",
		"POST /api/k12/data/import":              "k12.data_import",
	}

	for route, action := range expected {
		if got := auditRouteActions[route]; got != action {
			t.Errorf("audit action for %s = %q, want %q", route, got, action)
		}
	}
}
