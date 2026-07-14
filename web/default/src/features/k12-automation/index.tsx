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
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Download,
  FileText,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { SectionPageLayout } from '@/components/layout'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import {
  createK12Tasks,
  deleteK12Emails,
  exportK12Data,
  getK12Config,
  getK12Emails,
  getK12RefillStatus,
  getK12Readiness,
  getK12Summary,
  getK12Tasks,
  importK12Data,
  importK12Emails,
  importK12TaskChannel,
  runK12TaskAction,
  startK12Refill,
  submitK12Otp,
  updateK12Config,
} from './api'
import type {
  K12Config,
  K12Email,
  K12Readiness,
  K12Summary,
  K12Task,
} from './types'

type ConfigDraft = {
  workspaceIds: string
  openaiProxyUrls: string
  taskConcurrency: number
  route: 'request' | 'accept'
  runWorkspaceJoin: boolean
  runSub2Api: boolean
  sub2apiNoRtMode: boolean
  sub2apiUrl: string
  sub2apiEmail: string
  sub2apiPassword: string
  sub2apiGroupName: string
  sub2apiAutoRefillEnabled: boolean
  sub2apiRefillThreshold: number
  sub2apiRefillEmailCount: number
  defaultPassword: string
  smsBowerApiKey: string
  mailApiBaseUrl: string
}

const selectClassName =
  'border-input focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 h-8 w-full rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:ring-3'

function formatDate(value?: string) {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function errorMessage(error: unknown, fallback: string) {
  if (typeof error !== 'object' || !error) return fallback
  const candidate = error as {
    message?: string
    response?: { data?: { error?: string; message?: string } }
  }
  return (
    candidate.response?.data?.error ||
    candidate.response?.data?.message ||
    candidate.message ||
    fallback
  )
}

function statusBadge(status: string) {
  if (status === 'success' || status === 'free') return 'secondary' as const
  if (status === 'failed' || status === 'banned') return 'destructive' as const
  if (status === 'running' || status === 'queued') return 'default' as const
  return 'outline' as const
}

function Metric({ label, value }: { label: string; value?: number }) {
  return (
    <div className='bg-card rounded-lg border px-3 py-2.5'>
      <div className='text-muted-foreground text-xs'>{label}</div>
      <div className='mt-1 text-xl font-semibold tabular-nums'>
        {value ?? 0}
      </div>
    </div>
  )
}

function OverviewPanel({
  summary,
  readiness,
}: {
  summary?: K12Summary
  readiness?: K12Readiness
}) {
  const { t } = useTranslation()
  const capabilities = summary?.capabilities
  return (
    <div className='space-y-4'>
      {!capabilities?.canRunAutomation && (
        <Alert>
          <ShieldCheck />
          <AlertTitle>
            {t('Automation is disabled by deployment policy')}
          </AlertTitle>
          <AlertDescription>
            {t(
              'Read-only resource management and health checks remain available.'
            )}
          </AlertDescription>
        </Alert>
      )}

      {readiness && (
        <section>
          <div className='mb-2 flex flex-wrap items-center justify-between gap-2'>
            <h3 className='text-sm font-semibold'>{t('Readiness')}</h3>
            <div className='flex items-center gap-2'>
              <Badge
                variant={
                  readiness.configurationReady ? 'secondary' : 'destructive'
                }
              >
                {readiness.configurationReady
                  ? t('Configuration ready')
                  : t('Configuration blocked')}
              </Badge>
              <Badge
                variant={readiness.executionEnabled ? 'default' : 'outline'}
              >
                {readiness.executionEnabled
                  ? t('Execution enabled')
                  : t('Execution disabled')}
              </Badge>
            </div>
          </div>
          <div className='divide-y rounded-lg border'>
            {readiness.checks.map((check) => (
              <div
                key={check.id}
                className='grid min-h-10 grid-cols-[7rem_1fr] items-center gap-3 px-3 py-2 text-sm'
              >
                <Badge
                  variant={
                    check.status === 'block'
                      ? 'destructive'
                      : check.status === 'pass'
                        ? 'secondary'
                        : 'outline'
                  }
                  className='justify-center'
                >
                  {t(check.status)}
                </Badge>
                <span className='break-words'>{t(check.message)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className='mb-2 text-sm font-semibold'>{t('Mailbox pool')}</h3>
        <div className='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6'>
          <Metric label={t('Total')} value={summary?.emails.total} />
          <Metric label={t('Free')} value={summary?.emails.free} />
          <Metric label={t('Running')} value={summary?.emails.running} />
          <Metric label={t('Success')} value={summary?.emails.success} />
          <Metric label={t('Failed')} value={summary?.emails.failed} />
          <Metric label={t('Banned')} value={summary?.emails.banned} />
        </div>
      </section>

      <section>
        <h3 className='mb-2 text-sm font-semibold'>{t('Tasks')}</h3>
        <div className='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6'>
          <Metric label={t('Total')} value={summary?.tasks.total} />
          <Metric label={t('Queued')} value={summary?.tasks.queued} />
          <Metric label={t('Running')} value={summary?.tasks.running} />
          <Metric label={t('Success')} value={summary?.tasks.success} />
          <Metric label={t('Failed')} value={summary?.tasks.failed} />
          <Metric label={t('Canceled')} value={summary?.tasks.canceled} />
        </div>
      </section>

      <section className='grid gap-2 sm:grid-cols-2'>
        <div className='rounded-lg border px-3 py-3'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-sm font-medium'>{t('Automation')}</span>
            <Badge
              variant={capabilities?.canRunAutomation ? 'secondary' : 'outline'}
            >
              {capabilities?.canRunAutomation ? t('Enabled') : t('Disabled')}
            </Badge>
          </div>
        </div>
        <div className='rounded-lg border px-3 py-3'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-sm font-medium'>{t('Legacy K12 UI')}</span>
            <Badge
              variant={capabilities?.webUiEnabled ? 'destructive' : 'secondary'}
            >
              {capabilities?.webUiEnabled ? t('Enabled') : t('Disabled')}
            </Badge>
          </div>
        </div>
      </section>
    </div>
  )
}

function EmailsPanel({
  emails,
  canRunAutomation,
  busy,
  onChanged,
}: {
  emails: K12Email[]
  canRunAutomation: boolean
  busy: boolean
  onChanged: () => Promise<void>
}) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [importText, setImportText] = useState('')
  const [otpMode, setOtpMode] = useState<'auto' | 'manual'>('auto')

  const allSelected = emails.length > 0 && selected.size === emails.length
  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action()
      toast.success(success)
      setSelected(new Set())
      await onChanged()
    } catch (error) {
      toast.error(errorMessage(error, t('Request failed')))
    }
  }

  return (
    <div className='space-y-3'>
      <div className='grid gap-2 rounded-lg border p-3 lg:grid-cols-[minmax(0,1fr)_10rem_auto]'>
        <Textarea
          value={importText}
          onChange={(event) => setImportText(event.target.value)}
          placeholder={t('Mailbox records')}
          className='min-h-20 resize-y'
        />
        <select
          className={selectClassName}
          value={otpMode}
          onChange={(event) =>
            setOtpMode(event.target.value as 'auto' | 'manual')
          }
          aria-label={t('OTP mode')}
        >
          <option value='auto'>{t('Automatic OTP')}</option>
          <option value='manual'>{t('Manual OTP')}</option>
        </select>
        <Button
          className='self-start'
          disabled={!importText.trim() || busy}
          onClick={() =>
            void run(
              () => importK12Emails(importText, otpMode),
              t('Mailboxes imported')
            ).then(() => setImportText(''))
          }
        >
          <Upload data-icon='inline-start' />
          {t('Import')}
        </Button>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2'>
        <span className='text-muted-foreground text-sm'>
          {t('{{count}} selected', { count: selected.size })}
        </span>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            disabled={!selected.size || busy}
            onClick={() =>
              void run(
                () => deleteK12Emails([...selected]),
                t('Mailboxes removed')
              )
            }
          >
            <Trash2 data-icon='inline-start' />
            {t('Delete')}
          </Button>
          <Button
            disabled={!selected.size || busy || !canRunAutomation}
            onClick={() =>
              void run(() => createK12Tasks([...selected]), t('Tasks created'))
            }
          >
            <Play data-icon='inline-start' />
            {t('Create tasks')}
          </Button>
        </div>
      </div>

      <div className='overflow-hidden rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-10'>
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(checked) =>
                    setSelected(
                      checked
                        ? new Set(emails.map((item) => item.id))
                        : new Set()
                    )
                  }
                  aria-label={t('Select all')}
                />
              </TableHead>
              <TableHead>{t('Email')}</TableHead>
              <TableHead>{t('Status')}</TableHead>
              <TableHead>{t('OTP mode')}</TableHead>
              <TableHead>{t('Sub2API account')}</TableHead>
              <TableHead>{t('Updated')}</TableHead>
              <TableHead>{t('Last error')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {emails.map((email) => (
              <TableRow
                key={email.id}
                data-state={selected.has(email.id) ? 'selected' : undefined}
              >
                <TableCell>
                  <Checkbox
                    checked={selected.has(email.id)}
                    onCheckedChange={(checked) => {
                      const next = new Set(selected)
                      if (checked) next.add(email.id)
                      else next.delete(email.id)
                      setSelected(next)
                    }}
                    aria-label={t('Select {{email}}', { email: email.email })}
                  />
                </TableCell>
                <TableCell>
                  <div className='max-w-72 truncate font-medium'>
                    {email.email}
                  </div>
                  {email.parentEmail && (
                    <div className='text-muted-foreground max-w-72 truncate text-xs'>
                      {email.parentEmail}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={statusBadge(email.status)}>
                    {email.status}
                  </Badge>
                </TableCell>
                <TableCell>{email.otpMode || 'auto'}</TableCell>
                <TableCell>{email.sub2apiAccount || '-'}</TableCell>
                <TableCell>{formatDate(email.updatedAt)}</TableCell>
                <TableCell>
                  <span className='block max-w-72 truncate text-xs'>
                    {email.lastError || '-'}
                  </span>
                </TableCell>
              </TableRow>
            ))}
            {!emails.length && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className='text-muted-foreground h-24 text-center'
                >
                  {t('No mailboxes')}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function TasksPanel({
  tasks,
  canRunAutomation,
  busy,
  isRoot,
  onChanged,
}: {
  tasks: K12Task[]
  canRunAutomation: boolean
  busy: boolean
  isRoot: boolean
  onChanged: () => Promise<void>
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [otpCodes, setOtpCodes] = useState<Record<string, string>>({})

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action()
      toast.success(success)
      await onChanged()
    } catch (error) {
      toast.error(errorMessage(error, t('Request failed')))
    }
  }

  return (
    <div className='overflow-hidden rounded-lg border'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('Task')}</TableHead>
            <TableHead>{t('Email')}</TableHead>
            <TableHead>{t('Status')}</TableHead>
            <TableHead>{t('Workspace')}</TableHead>
            <TableHead>{t('Updated')}</TableHead>
            <TableHead className='text-right'>{t('Actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => {
            const isExpanded = expanded.has(task.id)
            const isActive =
              task.status === 'queued' || task.status === 'running'
            const isRetryable =
              task.status === 'failed' || task.status === 'canceled'
            return (
              <Fragment key={task.id}>
                <TableRow>
                  <TableCell>
                    <div className='max-w-52 truncate font-mono text-xs'>
                      {task.id}
                    </div>
                    <div className='text-muted-foreground text-xs'>
                      {task.kind || 'k12'}
                    </div>
                  </TableCell>
                  <TableCell>{task.email}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadge(task.status)}>
                      {task.status}
                    </Badge>
                    {task.waitingOtp && (
                      <Badge className='ml-1' variant='outline'>
                        OTP
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className='block max-w-64 truncate text-xs'>
                      {task.workspaceIds?.join(', ') || '-'}
                    </span>
                  </TableCell>
                  <TableCell>{formatDate(task.updatedAt)}</TableCell>
                  <TableCell>
                    <div className='flex justify-end gap-1'>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              aria-label={t('Task logs')}
                              onClick={() => {
                                const next = new Set(expanded)
                                if (isExpanded) next.delete(task.id)
                                else next.add(task.id)
                                setExpanded(next)
                              }}
                            />
                          }
                        >
                          <FileText />
                        </TooltipTrigger>
                        <TooltipContent>{t('Task logs')}</TooltipContent>
                      </Tooltip>
                      {task.status === 'success' && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                disabled={
                                  busy || !isRoot || !task.accessTokenPreview
                                }
                                aria-label={t('Import to channels')}
                                onClick={() =>
                                  void run(
                                    () => importK12TaskChannel(task.id),
                                    t('Channel imported')
                                  )
                                }
                              />
                            }
                          >
                            <Upload />
                          </TooltipTrigger>
                          <TooltipContent>
                            {t('Import to channels')}
                          </TooltipContent>
                        </Tooltip>
                      )}
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              disabled={busy || !task.accessTokenPreview}
                              aria-label={t('Check access token')}
                              onClick={() =>
                                void run(
                                  () => runK12TaskAction(task.id, 'check-at'),
                                  t('Access token checked')
                                )
                              }
                            />
                          }
                        >
                          <ShieldCheck />
                        </TooltipTrigger>
                        <TooltipContent>
                          {t('Check access token')}
                        </TooltipContent>
                      </Tooltip>
                      {isActive && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                disabled={busy}
                                aria-label={t('Cancel task')}
                                onClick={() =>
                                  void run(
                                    () => runK12TaskAction(task.id, 'cancel'),
                                    t('Task canceled')
                                  )
                                }
                              />
                            }
                          >
                            <XCircle />
                          </TooltipTrigger>
                          <TooltipContent>{t('Cancel task')}</TooltipContent>
                        </Tooltip>
                      )}
                      {isRetryable && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                disabled={busy || !canRunAutomation}
                                aria-label={t('Retry task')}
                                onClick={() =>
                                  void run(
                                    () => runK12TaskAction(task.id, 'retry'),
                                    t('Task queued for retry')
                                  )
                                }
                              />
                            }
                          >
                            <RotateCcw />
                          </TooltipTrigger>
                          <TooltipContent>{t('Retry task')}</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
                {isExpanded && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className='bg-muted/20 whitespace-normal'
                    >
                      {task.waitingOtp && (
                        <div className='mb-3 flex max-w-md items-center gap-2'>
                          <Input
                            inputMode='numeric'
                            maxLength={8}
                            value={otpCodes[task.id] || ''}
                            onChange={(event) =>
                              setOtpCodes((current) => ({
                                ...current,
                                [task.id]: event.target.value,
                              }))
                            }
                            placeholder={task.waitingOtpLabel || t('OTP code')}
                          />
                          <Button
                            disabled={!otpCodes[task.id]?.trim() || busy}
                            onClick={() =>
                              void run(
                                () => submitK12Otp(task.id, otpCodes[task.id]),
                                t('OTP submitted')
                              )
                            }
                          >
                            <CheckCircle2 data-icon='inline-start' />
                            {t('Submit')}
                          </Button>
                        </div>
                      )}
                      {task.error && (
                        <div className='text-destructive mb-2 text-xs'>
                          {task.error}
                        </div>
                      )}
                      <div className='max-h-72 space-y-1 overflow-auto font-mono text-xs'>
                        {(task.logs || []).map((log, index) => (
                          <div
                            key={`${log.at}-${index}`}
                            className='grid grid-cols-[10rem_3rem_1fr] gap-2'
                          >
                            <span className='text-muted-foreground'>
                              {formatDate(log.at)}
                            </span>
                            <span>{log.level}</span>
                            <span className='break-words whitespace-pre-wrap'>
                              {log.message}
                            </span>
                          </div>
                        ))}
                        {!task.logs?.length && (
                          <span className='text-muted-foreground'>
                            {t('No logs')}
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
          {!tasks.length && (
            <TableRow>
              <TableCell
                colSpan={6}
                className='text-muted-foreground h-24 text-center'
              >
                {t('No tasks')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

function createConfigDraft(config: K12Config): ConfigDraft {
  return {
    workspaceIds: (config.workspaceIds || []).join('\n'),
    openaiProxyUrls: (config.openaiProxyUrls || []).join('\n'),
    taskConcurrency: config.taskConcurrency || 1,
    route: config.route || 'request',
    runWorkspaceJoin: config.runWorkspaceJoin !== false,
    runSub2Api: config.runSub2Api === true,
    sub2apiNoRtMode: config.sub2apiNoRtMode === true,
    sub2apiUrl: config.sub2apiUrl || '',
    sub2apiEmail: config.sub2apiEmail || '',
    sub2apiPassword: '',
    sub2apiGroupName: config.sub2apiGroupName || 'k12',
    sub2apiAutoRefillEnabled: config.sub2apiAutoRefillEnabled === true,
    sub2apiRefillThreshold: config.sub2apiRefillThreshold || 5,
    sub2apiRefillEmailCount: config.sub2apiRefillEmailCount || 1,
    defaultPassword: '',
    smsBowerApiKey: '',
    mailApiBaseUrl: config.mailApiBaseUrl || '',
  }
}

function ToggleField({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className='flex h-9 items-center justify-between gap-3 rounded-lg border px-3'>
      <Label>{label}</Label>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  )
}

function ConfigPanel({
  config,
  isRoot,
  busy,
  onChanged,
}: {
  config?: K12Config
  isRoot: boolean
  busy: boolean
  onChanged: () => Promise<void>
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<ConfigDraft | null>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (config && !dirty) setDraft(createConfigDraft(config))
  }, [config, dirty])

  if (!draft)
    return (
      <div className='text-muted-foreground py-8 text-center'>
        {t('Loading')}
      </div>
    )

  const patch = <K extends keyof ConfigDraft>(
    key: K,
    value: ConfigDraft[K]
  ) => {
    setDirty(true)
    setDraft((current) => (current ? { ...current, [key]: value } : current))
  }
  const save = async () => {
    try {
      await updateK12Config({
        workspaceIds: draft.workspaceIds
          .split(/[\r\n,;]+/)
          .map((item) => item.trim())
          .filter(Boolean),
        openaiProxyUrls: draft.openaiProxyUrls
          .split(/[\r\n,;]+/)
          .map((item) => item.trim())
          .filter(Boolean),
        taskConcurrency: draft.taskConcurrency,
        route: draft.route,
        runWorkspaceJoin: draft.runWorkspaceJoin,
        runSub2Api: draft.runSub2Api,
        sub2apiNoRtMode: draft.sub2apiNoRtMode,
        sub2apiUrl: draft.sub2apiUrl,
        sub2apiEmail: draft.sub2apiEmail,
        sub2apiPassword: draft.sub2apiPassword,
        sub2apiGroupName: draft.sub2apiGroupName,
        sub2apiAutoRefillEnabled: draft.sub2apiAutoRefillEnabled,
        sub2apiRefillThreshold: draft.sub2apiRefillThreshold,
        sub2apiRefillEmailCount: draft.sub2apiRefillEmailCount,
        defaultPassword: draft.defaultPassword,
        smsBowerApiKey: draft.smsBowerApiKey,
        mailApiBaseUrl: draft.mailApiBaseUrl,
      })
      toast.success(t('Configuration saved'))
      setDirty(false)
      await onChanged()
    } catch (error) {
      toast.error(errorMessage(error, t('Failed to save configuration')))
    }
  }

  const disabled = !isRoot || busy
  return (
    <div className='space-y-4'>
      {!isRoot && (
        <Alert>
          <ShieldCheck />
          <AlertTitle>{t('Root permission required')}</AlertTitle>
        </Alert>
      )}
      <div className='grid gap-4 xl:grid-cols-2'>
        <section className='space-y-3'>
          <h3 className='text-sm font-semibold'>
            {t('Workspace and routing')}
          </h3>
          <div className='space-y-1.5'>
            <Label htmlFor='k12-workspaces'>{t('Workspace IDs')}</Label>
            <Textarea
              id='k12-workspaces'
              value={draft.workspaceIds}
              disabled={disabled}
              onChange={(event) => patch('workspaceIds', event.target.value)}
              className='min-h-24 font-mono text-xs'
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='k12-proxies'>{t('OpenAI proxy URLs')}</Label>
            <Textarea
              id='k12-proxies'
              value={draft.openaiProxyUrls}
              disabled={disabled}
              onChange={(event) => patch('openaiProxyUrls', event.target.value)}
              className='min-h-20 font-mono text-xs'
            />
          </div>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='k12-concurrency'>{t('Concurrency')}</Label>
              <Input
                id='k12-concurrency'
                type='number'
                min={1}
                max={10}
                value={draft.taskConcurrency}
                disabled={disabled}
                onChange={(event) =>
                  patch('taskConcurrency', Number(event.target.value))
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='k12-route'>{t('Workspace route')}</Label>
              <select
                id='k12-route'
                className={selectClassName}
                value={draft.route}
                disabled={disabled}
                onChange={(event) =>
                  patch('route', event.target.value as 'request' | 'accept')
                }
              >
                <option value='request'>request</option>
                <option value='accept'>accept</option>
              </select>
            </div>
          </div>
          <ToggleField
            label={t('Join workspace')}
            checked={draft.runWorkspaceJoin}
            disabled={disabled}
            onChange={(value) => patch('runWorkspaceJoin', value)}
          />
        </section>

        <section className='space-y-3'>
          <h3 className='text-sm font-semibold'>{t('Sub2API')}</h3>
          <ToggleField
            label={t('Push to Sub2API')}
            checked={draft.runSub2Api}
            disabled={disabled}
            onChange={(value) => patch('runSub2Api', value)}
          />
          <ToggleField
            label={t('No refresh-token mode')}
            checked={draft.sub2apiNoRtMode}
            disabled={disabled || !draft.runSub2Api}
            onChange={(value) => patch('sub2apiNoRtMode', value)}
          />
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='sub2api-url'>{t('Base URL')}</Label>
              <Input
                id='sub2api-url'
                value={draft.sub2apiUrl}
                disabled={disabled}
                onChange={(event) => patch('sub2apiUrl', event.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='sub2api-group'>{t('Group')}</Label>
              <Input
                id='sub2api-group'
                value={draft.sub2apiGroupName}
                disabled={disabled}
                onChange={(event) =>
                  patch('sub2apiGroupName', event.target.value)
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='sub2api-email'>{t('Email')}</Label>
              <Input
                id='sub2api-email'
                value={draft.sub2apiEmail}
                disabled={disabled}
                onChange={(event) => patch('sub2apiEmail', event.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='sub2api-password'>{t('Password')}</Label>
              <Input
                id='sub2api-password'
                type='password'
                value={draft.sub2apiPassword}
                disabled={disabled}
                placeholder={config?.sub2apiPasswordMasked || ''}
                onChange={(event) =>
                  patch('sub2apiPassword', event.target.value)
                }
              />
            </div>
          </div>
          <ToggleField
            label={t('Automatic refill')}
            checked={draft.sub2apiAutoRefillEnabled}
            disabled={disabled}
            onChange={(value) => patch('sub2apiAutoRefillEnabled', value)}
          />
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='refill-threshold'>{t('Refill threshold')}</Label>
              <Input
                id='refill-threshold'
                type='number'
                min={0}
                value={draft.sub2apiRefillThreshold}
                disabled={disabled}
                onChange={(event) =>
                  patch('sub2apiRefillThreshold', Number(event.target.value))
                }
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='refill-count'>{t('Refill count')}</Label>
              <Input
                id='refill-count'
                type='number'
                min={1}
                value={draft.sub2apiRefillEmailCount}
                disabled={disabled}
                onChange={(event) =>
                  patch('sub2apiRefillEmailCount', Number(event.target.value))
                }
              />
            </div>
          </div>
        </section>
      </div>

      <section className='space-y-3 border-t pt-4'>
        <h3 className='text-sm font-semibold'>{t('Secrets')}</h3>
        <div className='grid gap-3 sm:grid-cols-3'>
          <div className='space-y-1.5'>
            <Label htmlFor='k12-default-password'>
              {t('Default password')}
            </Label>
            <Input
              id='k12-default-password'
              type='password'
              value={draft.defaultPassword}
              disabled={disabled}
              placeholder={config?.defaultPasswordMasked || ''}
              onChange={(event) => patch('defaultPassword', event.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='k12-smsbower-key'>{t('SMSBower API key')}</Label>
            <Input
              id='k12-smsbower-key'
              type='password'
              value={draft.smsBowerApiKey}
              disabled={disabled}
              placeholder={config?.smsBowerApiKeyMasked || ''}
              onChange={(event) => patch('smsBowerApiKey', event.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='k12-mail-api'>{t('Mail API URL')}</Label>
            <Input
              id='k12-mail-api'
              value={draft.mailApiBaseUrl}
              disabled={disabled}
              onChange={(event) => patch('mailApiBaseUrl', event.target.value)}
            />
          </div>
        </div>
      </section>

      <div className='flex justify-end'>
        <Button disabled={disabled || !dirty} onClick={() => void save()}>
          <Save data-icon='inline-start' />
          {t('Save')}
        </Button>
      </div>
    </div>
  )
}

export function K12Automation() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const isRoot = useAuthStore(
    (state) => state.auth.user?.role === ROLE.SUPER_ADMIN
  )

  const summaryQuery = useQuery({
    queryKey: ['k12', 'summary'],
    queryFn: getK12Summary,
    refetchInterval: 5000,
    retry: false,
  })
  const emailsQuery = useQuery({
    queryKey: ['k12', 'emails'],
    queryFn: getK12Emails,
    refetchInterval: 10000,
    retry: false,
  })
  const tasksQuery = useQuery({
    queryKey: ['k12', 'tasks'],
    queryFn: getK12Tasks,
    refetchInterval: 5000,
    retry: false,
  })
  const configQuery = useQuery({
    queryKey: ['k12', 'config'],
    queryFn: getK12Config,
    retry: false,
  })
  const readinessQuery = useQuery({
    queryKey: ['k12', 'readiness'],
    queryFn: getK12Readiness,
    refetchInterval: 5000,
    retry: false,
  })
  const refillQuery = useQuery({
    queryKey: ['k12', 'refill'],
    queryFn: getK12RefillStatus,
    refetchInterval: 10000,
    retry: false,
  })

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['k12'] })
  }
  const withBusy = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }
  const downloadBackup = () =>
    withBusy(async () => {
      try {
        const blob = await exportK12Data()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `new-api-k12-${new Date().toISOString().slice(0, 10)}.json`
        link.click()
        URL.revokeObjectURL(url)
      } catch (error) {
        toast.error(errorMessage(error, t('Export failed')))
      }
    })
  const restoreBackup = (file?: File) =>
    withBusy(async () => {
      if (!file) return
      try {
        await importK12Data(JSON.parse(await file.text()))
        toast.success(t('Backup restored'))
        await refresh()
      } catch (error) {
        toast.error(errorMessage(error, t('Import failed')))
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    })

  const summary = summaryQuery.data
  const online =
    summaryQuery.isSuccess &&
    readinessQuery.isSuccess &&
    !summaryQuery.error &&
    !readinessQuery.error
  const canRunAutomation = online && readinessQuery.data?.ready === true
  const workerError = useMemo(
    () =>
      summaryQuery.error || readinessQuery.error
        ? errorMessage(
            summaryQuery.error || readinessQuery.error,
            t('Worker unavailable')
          )
        : '',
    [readinessQuery.error, summaryQuery.error, t]
  )

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>
        <span className='flex min-w-48 flex-wrap items-center gap-x-2 gap-y-1'>
          <span className='w-full shrink-0 sm:w-auto'>
            {t('K12 Automation')}
          </span>
          <Badge variant={online ? 'secondary' : 'destructive'}>
            {online ? t('Online') : t('Offline')}
          </Badge>
          {online && (
            <Badge variant={canRunAutomation ? 'default' : 'outline'}>
              {canRunAutomation ? t('Active') : t('Read only')}
            </Badge>
          )}
        </span>
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size='icon'
                variant='outline'
                disabled={busy}
                aria-label={t('Refresh')}
                onClick={() => void refresh()}
              />
            }
          >
            <RefreshCw className={busy ? 'animate-spin' : ''} />
          </TooltipTrigger>
          <TooltipContent>{t('Refresh')}</TooltipContent>
        </Tooltip>
        {isRoot && (
          <>
            <Button
              variant='outline'
              disabled={busy || !online}
              onClick={() => void downloadBackup()}
            >
              <Download data-icon='inline-start' />
              <span className='hidden sm:inline'>{t('Backup')}</span>
            </Button>
            <input
              ref={fileInputRef}
              type='file'
              accept='application/json,.json'
              className='hidden'
              onChange={(event) => void restoreBackup(event.target.files?.[0])}
            />
            <Button
              variant='outline'
              disabled={busy || !online}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload data-icon='inline-start' />
              <span className='hidden sm:inline'>{t('Restore')}</span>
            </Button>
          </>
        )}
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        {workerError ? (
          <Alert variant='destructive'>
            <XCircle />
            <AlertTitle>{t('K12 Worker unavailable')}</AlertTitle>
            <AlertDescription>{workerError}</AlertDescription>
          </Alert>
        ) : (
          <Tabs defaultValue='overview' className='h-full min-h-0'>
            <TabsList className='shrink-0'>
              <TabsTrigger value='overview'>{t('Overview')}</TabsTrigger>
              <TabsTrigger value='emails'>{t('Mailboxes')}</TabsTrigger>
              <TabsTrigger value='tasks'>{t('Tasks')}</TabsTrigger>
              <TabsTrigger value='config'>{t('Configuration')}</TabsTrigger>
            </TabsList>
            <div className='min-h-0 flex-1 overflow-auto pt-3'>
              <TabsContent value='overview'>
                <OverviewPanel
                  summary={summary}
                  readiness={readinessQuery.data}
                />
                <div className='mt-4 flex justify-end'>
                  <Button
                    variant='outline'
                    disabled={
                      busy || !canRunAutomation || refillQuery.data?.running
                    }
                    onClick={() =>
                      void withBusy(async () => {
                        try {
                          await startK12Refill()
                          toast.success(t('Refill check started'))
                          await refresh()
                        } catch (error) {
                          toast.error(errorMessage(error, t('Request failed')))
                        }
                      })
                    }
                  >
                    <RotateCcw data-icon='inline-start' />
                    {t('Run refill check')}
                  </Button>
                </div>
              </TabsContent>
              <TabsContent value='emails'>
                <EmailsPanel
                  emails={emailsQuery.data?.items || []}
                  canRunAutomation={canRunAutomation}
                  busy={busy}
                  onChanged={refresh}
                />
              </TabsContent>
              <TabsContent value='tasks'>
                <TasksPanel
                  tasks={tasksQuery.data?.items || []}
                  canRunAutomation={canRunAutomation}
                  busy={busy}
                  isRoot={isRoot}
                  onChanged={refresh}
                />
              </TabsContent>
              <TabsContent value='config'>
                <ConfigPanel
                  config={configQuery.data}
                  isRoot={isRoot}
                  busy={busy}
                  onChanged={refresh}
                />
              </TabsContent>
            </div>
          </Tabs>
        )}
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
