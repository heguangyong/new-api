package controller

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/channel/codex"
	"github.com/QuantumNous/new-api/service"

	"github.com/gin-gonic/gin"
)

const codexCredentialImportBodyLimit = 8 << 20

func ImportCodexCredentials(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, codexCredentialImportBodyLimit)
	request := service.CodexCredentialImportRequest{}
	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusOK, gin.H{"success": false, "message": "invalid credential import request"})
		return
	}

	if strings.TrimSpace(request.Options.Models) == "" {
		request.Options.Models = strings.Join(codex.ModelList, ",")
	}
	if strings.TrimSpace(request.Options.TestModel) == "" {
		request.Options.TestModel = "gpt-5.3-codex"
	}
	request.Options.Source = "k12"

	result, err := service.ImportCodexCredentials(request)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	if result.Created > 0 || result.Updated > 0 {
		model.InitChannelCache()
		service.ResetProxyClientCache()
	}
	recordManageAudit(c, "channel.codex_credential_import", map[string]interface{}{
		"created": result.Created,
		"updated": result.Updated,
		"skipped": result.Skipped,
		"invalid": result.Invalid,
	})
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": fmt.Sprintf("created %d, updated %d, skipped %d, invalid %d", result.Created, result.Updated, result.Skipped, result.Invalid),
		"data":    result,
	})
}
