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
import { z } from 'zod'

import type { CodexCredentialImportRecord } from '../api'

export const codexCredentialImportFormSchema = z.object({
  payload: z.string().trim().min(1, 'Credential JSON is required'),
  name_prefix: z.string().trim().min(1).max(80),
  group: z.string().trim().min(1).max(64),
  tag: z.string().trim().min(1).max(64),
  duplicate_policy: z.enum(['skip', 'update']),
})

export type CodexCredentialImportFormData = z.infer<
  typeof codexCredentialImportFormSchema
>

export const codexCredentialImportFormDefaults: CodexCredentialImportFormData =
  {
    payload: '',
    name_prefix: 'K12 Codex',
    group: 'default',
    tag: 'k12',
    duplicate_policy: 'skip',
  }

function isCredentialRecord(
  value: unknown
): value is CodexCredentialImportRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function recordsFromJSONValue(value: unknown): CodexCredentialImportRecord[] {
  if (Array.isArray(value)) {
    if (!value.every(isCredentialRecord)) {
      throw new Error('Credential array must contain JSON objects')
    }
    return value
  }
  if (!isCredentialRecord(value)) {
    throw new Error('Credential JSON must be an object or array')
  }
  if ('credentials' in value) {
    return recordsFromJSONValue(value.credentials)
  }
  return [value]
}

export function parseCodexCredentialPayload(
  payload: string
): CodexCredentialImportRecord[] {
  const trimmed = payload.trim()
  if (!trimmed) {
    throw new Error('Credential JSON is required')
  }

  try {
    return recordsFromJSONValue(JSON.parse(trimmed) as unknown)
  } catch (error: unknown) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    if (lines.length <= 1) {
      throw error
    }
    const records = lines.flatMap((line) =>
      recordsFromJSONValue(JSON.parse(line) as unknown)
    )
    if (records.length > 1000) {
      throw new Error('A maximum of 1000 credentials can be imported at once')
    }
    return records
  }
}
