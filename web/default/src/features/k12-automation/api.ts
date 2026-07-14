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
import { api } from '@/lib/api'

import type {
  K12Config,
  K12Email,
  K12List,
  K12Readiness,
  K12RefillStatus,
  K12Summary,
  K12Task,
} from './types'

const actionConfig = { skipBusinessError: true, skipErrorHandler: true }

export async function getK12Summary(): Promise<K12Summary> {
  const response = await api.get('/api/k12/summary', {
    ...actionConfig,
    disableDuplicate: true,
  })
  return response.data
}

export async function getK12Readiness(): Promise<K12Readiness> {
  const response = await api.get('/api/k12/readiness', {
    ...actionConfig,
    disableDuplicate: true,
  })
  return response.data
}

export async function getK12Emails(): Promise<K12List<K12Email>> {
  const response = await api.get('/api/k12/emails', actionConfig)
  return response.data
}

export async function getK12Tasks(): Promise<K12List<K12Task>> {
  const response = await api.get('/api/k12/tasks', {
    ...actionConfig,
    disableDuplicate: true,
  })
  return response.data
}

export async function getK12Config(): Promise<K12Config> {
  const response = await api.get('/api/k12/config', actionConfig)
  return response.data.config
}

export async function getK12RefillStatus(): Promise<K12RefillStatus> {
  const response = await api.get('/api/k12/sub2api/refill/status', actionConfig)
  return response.data
}

export async function updateK12Config(config: Partial<K12Config>) {
  const response = await api.patch('/api/k12/config', config, actionConfig)
  return response.data
}

export async function importK12Emails(
  text: string,
  otpMode: 'auto' | 'manual'
) {
  const response = await api.post(
    '/api/k12/emails/import',
    { text, otpMode },
    actionConfig
  )
  return response.data
}

export async function deleteK12Emails(ids: string[]) {
  const response = await api.post(
    '/api/k12/emails/delete',
    { ids },
    actionConfig
  )
  return response.data
}

export async function createK12Tasks(emailIds: string[]) {
  const response = await api.post('/api/k12/tasks', { emailIds }, actionConfig)
  return response.data
}

export async function runK12TaskAction(
  taskId: string,
  action: 'cancel' | 'retry' | 'check-at',
  body: Record<string, unknown> = {}
) {
  const response = await api.post(
    `/api/k12/tasks/${encodeURIComponent(taskId)}/${action}`,
    body,
    actionConfig
  )
  return response.data
}

export async function submitK12Otp(taskId: string, code: string) {
  const response = await api.post(
    `/api/k12/tasks/${encodeURIComponent(taskId)}/otp`,
    { code },
    actionConfig
  )
  return response.data
}

export async function importK12TaskChannel(taskId: string) {
  const response = await api.post(
    `/api/k12/tasks/${encodeURIComponent(taskId)}/import-channel`,
    {},
    actionConfig
  )
  return response.data
}

export async function startK12Refill() {
  const response = await api.post(
    '/api/k12/sub2api/refill/start',
    {},
    actionConfig
  )
  return response.data
}

export async function exportK12Data(): Promise<Blob> {
  const response = await api.get('/api/k12/data/export', {
    ...actionConfig,
    responseType: 'blob',
  })
  return response.data
}

export async function importK12Data(data: unknown) {
  const response = await api.post('/api/k12/data/import', data, actionConfig)
  return response.data
}
