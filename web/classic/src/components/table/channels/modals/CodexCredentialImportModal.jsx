/*
Copyright (C) 2025 QuantumNous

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

import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, Modal, Select, TextArea } from '@douyinfe/semi-ui';
import { FileJson2 } from 'lucide-react';
import { API, showError, showSuccess } from '../../../../helpers';
import { parseCodexCredentialPayload } from '../../../../helpers/codexCredentialImport';

const initialValues = {
  payload: '',
  namePrefix: 'K12 Codex',
  group: 'default',
  tag: 'k12',
  duplicatePolicy: 'skip',
};

const CodexCredentialImportModal = ({ visible, onCancel, onImported }) => {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);
  const [values, setValues] = useState(initialValues);
  const [importing, setImporting] = useState(false);

  const updateValue = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const closeModal = () => {
    if (importing) return;
    setValues(initialValues);
    onCancel();
  };

  const validateRecordCount = (records) => {
    if (records.length > 1000) {
      throw new Error('每次最多可导入 1000 个凭据');
    }
    return records;
  };

  const handleFiles = async (event) => {
    const files = [...(event.currentTarget.files || [])];
    event.currentTarget.value = '';
    if (files.length === 0) return;

    try {
      const records = validateRecordCount(
        (
          await Promise.all(
            files.map(async (file) =>
              parseCodexCredentialPayload(await file.text()),
            ),
          )
        ).flat(),
      );
      updateValue('payload', JSON.stringify(records, null, 2));
    } catch (error) {
      showError(t(error?.message || '凭据 JSON 无效'));
    }
  };

  const submitImport = async () => {
    let credentials;
    try {
      credentials = validateRecordCount(
        parseCodexCredentialPayload(values.payload),
      );
    } catch (error) {
      showError(t(error?.message || '凭据 JSON 无效'));
      return;
    }

    if (
      !values.namePrefix.trim() ||
      !values.group.trim() ||
      !values.tag.trim()
    ) {
      showError(t('必填项不能为空'));
      return;
    }

    setImporting(true);
    try {
      const response = await API.post(
        '/api/channel/codex/import',
        {
          credentials,
          options: {
            name_prefix: values.namePrefix.trim(),
            group: values.group.trim(),
            tag: values.tag.trim(),
            duplicate_policy: values.duplicatePolicy,
          },
        },
        { skipErrorHandler: true },
      );
      const { success, message, data } = response?.data || {};
      if (!success || !data) {
        throw new Error(message || '导入凭据失败');
      }
      showSuccess(
        t(
          'Codex 凭据导入完成：新建 {{created}} 个，更新 {{updated}} 个，跳过 {{skipped}} 个，无效 {{invalid}} 个',
          data,
        ),
      );
      await onImported();
      setValues(initialValues);
      onCancel();
    } catch (error) {
      showError(error?.message || t('导入凭据失败'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      title={t('导入 Codex 凭据')}
      visible={visible}
      onOk={submitImport}
      onCancel={closeModal}
      okText={importing ? t('正在导入...') : t('导入')}
      cancelText={t('取消')}
      confirmLoading={importing}
      maskClosable={false}
      centered
      width={720}
    >
      <div className='flex flex-col gap-4'>
        <div>
          <label className='mb-2 block font-medium' htmlFor='codex-json-files'>
            {t('JSON 文件')}
          </label>
          <input
            ref={fileInputRef}
            id='codex-json-files'
            className='hidden'
            type='file'
            accept='.json,.jsonl,application/json'
            multiple
            onChange={handleFiles}
            disabled={importing}
          />
          <Button
            icon={<FileJson2 size={16} />}
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            {t('JSON 文件')}
          </Button>
        </div>

        <div>
          <label
            className='mb-2 block font-medium'
            htmlFor='codex-credential-json'
          >
            {t('凭据 JSON')}
          </label>
          <TextArea
            id='codex-credential-json'
            value={values.payload}
            onChange={(value) => updateValue('payload', value)}
            autosize={{ minRows: 9, maxRows: 18 }}
            disabled={importing}
            style={{ fontFamily: 'monospace', fontSize: 12 }}
          />
        </div>

        <div className='grid grid-cols-1 gap-4 md:grid-cols-3'>
          <div>
            <label
              className='mb-2 block font-medium'
              htmlFor='codex-name-prefix'
            >
              {t('名称前缀')}
            </label>
            <Input
              id='codex-name-prefix'
              value={values.namePrefix}
              onChange={(value) => updateValue('namePrefix', value)}
              disabled={importing}
            />
          </div>
          <div>
            <label className='mb-2 block font-medium' htmlFor='codex-group'>
              {t('分组')}
            </label>
            <Input
              id='codex-group'
              value={values.group}
              onChange={(value) => updateValue('group', value)}
              disabled={importing}
            />
          </div>
          <div>
            <label className='mb-2 block font-medium' htmlFor='codex-tag'>
              {t('标签')}
            </label>
            <Input
              id='codex-tag'
              value={values.tag}
              onChange={(value) => updateValue('tag', value)}
              disabled={importing}
            />
          </div>
        </div>

        <div>
          <label
            className='mb-2 block font-medium'
            htmlFor='codex-duplicate-policy'
          >
            {t('已有凭据')}
          </label>
          <Select
            id='codex-duplicate-policy'
            value={values.duplicatePolicy}
            onChange={(value) => updateValue('duplicatePolicy', value)}
            disabled={importing}
            className='w-full'
          >
            <Select.Option value='skip'>{t('跳过')}</Select.Option>
            <Select.Option value='update'>{t('更新')}</Select.Option>
          </Select>
        </div>
      </div>
    </Modal>
  );
};

export default CodexCredentialImportModal;
