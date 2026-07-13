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
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { FileJson2, Loader2 } from 'lucide-react'
import { type ChangeEvent, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

import {
  importCodexCredentials,
  type CodexCredentialImportRecord,
} from '../../api'
import { channelsQueryKeys } from '../../lib'
import {
  codexCredentialImportFormDefaults,
  codexCredentialImportFormSchema,
  parseCodexCredentialPayload,
  type CodexCredentialImportFormData,
} from '../../lib/codex-credential-import'

type CodexCredentialImportDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CodexCredentialImportDialog(
  props: CodexCredentialImportDialogProps
) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [isImporting, setIsImporting] = useState(false)
  const form = useForm<CodexCredentialImportFormData>({
    resolver: zodResolver(codexCredentialImportFormSchema),
    defaultValues: codexCredentialImportFormDefaults,
  })

  const closeDialog = () => {
    form.reset(codexCredentialImportFormDefaults)
    props.onOpenChange(false)
  }

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.currentTarget.files ?? [])]
    event.currentTarget.value = ''
    if (files.length === 0) return

    try {
      const records = (
        await Promise.all(
          files.map(async (file) =>
            parseCodexCredentialPayload(await file.text())
          )
        )
      ).flat()
      if (records.length > 1000) {
        throw new Error(
          t('A maximum of 1000 credentials can be imported at once')
        )
      }
      form.setValue('payload', JSON.stringify(records, null, 2), {
        shouldDirty: true,
        shouldValidate: true,
      })
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? t(error.message) : t('Invalid credential JSON')
      )
    }
  }

  const submitImport = async (values: CodexCredentialImportFormData) => {
    let credentials: CodexCredentialImportRecord[]
    try {
      credentials = parseCodexCredentialPayload(values.payload)
    } catch (error: unknown) {
      form.setError('payload', {
        message:
          error instanceof Error
            ? t(error.message)
            : t('Invalid credential JSON'),
      })
      return
    }
    if (credentials.length > 1000) {
      form.setError('payload', {
        message: t('A maximum of 1000 credentials can be imported at once'),
      })
      return
    }

    setIsImporting(true)
    try {
      const response = await importCodexCredentials({
        credentials,
        options: {
          name_prefix: values.name_prefix,
          group: values.group,
          tag: values.tag,
          duplicate_policy: values.duplicate_policy,
        },
      })
      if (!response.success || !response.data) {
        throw new Error(response.message || t('Failed to import credentials'))
      }
      toast.success(
        t(
          'Codex credentials imported: {{created}} created, {{updated}} updated, {{skipped}} skipped, {{invalid}} invalid',
          response.data
        )
      )
      await queryClient.invalidateQueries({
        queryKey: channelsQueryKeys.lists(),
      })
      closeDialog()
    } catch (error: unknown) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('Failed to import credentials')
      )
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open && !isImporting) closeDialog()
      }}
      title={t('Import Codex Credentials')}
      contentHeight='min(34rem, calc(100vh - 14rem))'
      bodyClassName='space-y-4'
      footer={
        <>
          <Button
            variant='outline'
            onClick={closeDialog}
            disabled={isImporting}
          >
            {t('Cancel')}
          </Button>
          <Button
            onClick={form.handleSubmit(submitImport)}
            disabled={isImporting}
          >
            {isImporting ? <Loader2 className='animate-spin' /> : <FileJson2 />}
            {isImporting ? t('Importing...') : t('Import')}
          </Button>
        </>
      }
    >
      <form className='space-y-4' onSubmit={form.handleSubmit(submitImport)}>
        <div className='space-y-2'>
          <Label htmlFor='codex-credential-files'>{t('JSON Files')}</Label>
          <Input
            id='codex-credential-files'
            type='file'
            accept='.json,.jsonl,application/json'
            multiple
            onChange={handleFiles}
            disabled={isImporting}
          />
        </div>

        <div className='space-y-2'>
          <Label htmlFor='codex-credential-payload'>
            {t('Credential JSON')}
          </Label>
          <Textarea
            id='codex-credential-payload'
            className='min-h-48 resize-y font-mono text-xs'
            autoComplete='off'
            spellCheck={false}
            aria-invalid={Boolean(form.formState.errors.payload)}
            {...form.register('payload')}
          />
          {form.formState.errors.payload?.message ? (
            <p className='text-destructive text-xs'>
              {t(form.formState.errors.payload.message)}
            </p>
          ) : null}
        </div>

        <div className='grid gap-4 sm:grid-cols-3'>
          <div className='space-y-2'>
            <Label htmlFor='codex-name-prefix'>{t('Name Prefix')}</Label>
            <Input id='codex-name-prefix' {...form.register('name_prefix')} />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='codex-import-group'>{t('Group')}</Label>
            <Input id='codex-import-group' {...form.register('group')} />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='codex-import-tag'>{t('Tag')}</Label>
            <Input id='codex-import-tag' {...form.register('tag')} />
          </div>
        </div>

        <div className='space-y-2'>
          <Label htmlFor='codex-duplicate-policy'>
            {t('Existing Credentials')}
          </Label>
          <Controller
            control={form.control}
            name='duplicate_policy'
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id='codex-duplicate-policy' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='skip'>{t('Skip')}</SelectItem>
                  <SelectItem value='update'>{t('Update')}</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </form>
    </Dialog>
  )
}
