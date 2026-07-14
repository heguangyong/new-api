/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

export type K12Capabilities = {
  automationEnabled: boolean
  sentinelEnabled: boolean
  canRunAutomation: boolean
  webUiEnabled: boolean
}

export type K12ReadinessCheck = {
  id: string
  status: 'pass' | 'warn' | 'block'
  domain: 'deployment' | 'config'
  message: string
}

export type K12Readiness = {
  ready: boolean
  configurationReady: boolean
  executionEnabled: boolean
  checks: K12ReadinessCheck[]
  blockers: string[]
  warnings: string[]
}

export type K12StatusCount = {
  total: number
  free?: number
  queued?: number
  running: number
  success: number
  failed: number
  banned?: number
  canceled?: number
}

export type K12Summary = {
  capabilities: K12Capabilities
  emails: K12StatusCount
  tasks: K12StatusCount
  config: K12Config
  sub2apiRefill?: K12RefillStatus
}

export type K12Config = {
  workspaceIds: string[]
  route: 'request' | 'accept'
  taskConcurrency: number
  defaultProxyUrl: string
  openaiProxyUrls: string[]
  openaiFetchTimeoutMs: number
  joinIntervalMs: number
  joinMaxRetries: number
  runWorkspaceJoin: boolean
  runSub2Api: boolean
  sub2apiNoRtMode: boolean
  sub2apiUrl: string
  sub2apiEmail: string
  sub2apiPassword: string
  sub2apiPasswordPresent?: boolean
  sub2apiPasswordMasked?: string
  sub2apiGroupName: string
  sub2apiAutoRefillEnabled: boolean
  sub2apiRefillGroupName: string
  sub2apiRefillThreshold: number
  sub2apiRefillEmailCount: number
  sub2apiRefillIntervalMs: number
  smsBowerMailEnabled: boolean
  gmailMailProvider: string
  smsBowerApiKey: string
  smsBowerApiKeyPresent?: boolean
  smsBowerApiKeyMasked?: string
  mailApiBaseUrl: string
  defaultPassword: string
  defaultPasswordPresent?: boolean
  defaultPasswordMasked?: string
  jsonOutFormat: 'sub2api' | 'cpa'
}

export type K12Email = {
  id: string
  email: string
  parentEmail?: string
  otpMode?: 'auto' | 'manual' | 'smsbower-mail' | 'emailnator'
  status: 'free' | 'running' | 'success' | 'failed' | 'banned'
  importedAt: string
  updatedAt: string
  lastTaskId?: string
  lastError?: string
  sub2apiAccount?: string
}

export type K12TaskLog = {
  at: string
  level: 'info' | 'ok' | 'warn' | 'error'
  message: string
}

export type K12Task = {
  id: string
  kind?: 'k12' | 'at-repair'
  emailId: string
  email: string
  status: 'queued' | 'running' | 'success' | 'failed' | 'canceled'
  route: 'request' | 'accept'
  workspaceIds: string[]
  createdAt: string
  updatedAt: string
  startedAt?: string
  finishedAt?: string
  error?: string
  accessTokenPreview?: string
  accessTokenLiveness?: string
  accessTokenLivenessMessage?: string
  accessTokenLivenessCheckedAt?: string
  sub2apiAccount?: string
  waitingOtp?: boolean
  waitingOtpLabel?: string
  waitingOtpEmail?: string
  logs: K12TaskLog[]
}

export type K12RefillStatus = {
  running?: boolean
  enabled?: boolean
  nextCheckAt?: string
  lastCheckedAt?: string
  lastError?: string
  lastResult?: {
    message?: string
    normalAccounts?: number
    threshold?: number
    createdTasks?: number
  } | null
}

export type K12List<T> = {
  items: T[]
  count: number
}
