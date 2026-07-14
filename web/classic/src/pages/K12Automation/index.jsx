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
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banner,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Select,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  TextArea,
  Typography,
} from '@douyinfe/semi-ui';
import {
  Download,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { API, isRoot, showError, showSuccess } from '../../helpers';

const { Title, Text } = Typography;

const requestConfig = { skipErrorHandler: true };

function messageFromError(error, fallback) {
  return (
    error?.response?.data?.error ||
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusColor(status) {
  if (status === 'success' || status === 'free') return 'green';
  if (status === 'failed' || status === 'banned') return 'red';
  if (status === 'running' || status === 'queued') return 'blue';
  return 'grey';
}

function MetricGrid({ title, data, fields }) {
  return (
    <Card className='mb-3' style={{ borderRadius: 8 }}>
      <Title heading={6}>{title}</Title>
      <Descriptions
        row
        data={fields.map(([item, label]) => ({
          key: label,
          value: data?.[item] ?? 0,
        }))}
      />
    </Card>
  );
}

export default function K12Automation() {
  const { t } = useTranslation();
  const restoreInputRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [readiness, setReadiness] = useState(null);
  const [emails, setEmails] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [config, setConfig] = useState(null);
  const [configDraft, setConfigDraft] = useState(null);
  const [selectedEmailIds, setSelectedEmailIds] = useState([]);
  const [mailboxText, setMailboxText] = useState('');
  const [otpMode, setOtpMode] = useState('auto');
  const [otpCodes, setOtpCodes] = useState({});

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [summaryRes, readinessRes, emailsRes, tasksRes, configRes] =
          await Promise.all([
            API.get('/api/k12/summary', requestConfig),
            API.get('/api/k12/readiness', requestConfig),
            API.get('/api/k12/emails', requestConfig),
            API.get('/api/k12/tasks', {
              ...requestConfig,
              disableDuplicate: true,
            }),
            API.get('/api/k12/config', requestConfig),
          ]);
        setSummary(summaryRes.data);
        setReadiness(readinessRes.data);
        setEmails(emailsRes.data.items || []);
        setTasks(tasksRes.data.items || []);
        setConfig(configRes.data.config);
        setConfigDraft(
          (current) =>
            current || {
              ...configRes.data.config,
              workspaceIdsText: (configRes.data.config.workspaceIds || []).join(
                '\n',
              ),
              openaiProxyUrlsText: (
                configRes.data.config.openaiProxyUrls || []
              ).join('\n'),
              defaultPassword: '',
              sub2apiPassword: '',
              smsBowerApiKey: '',
            },
        );
        setError('');
      } catch (requestError) {
        setReadiness(null);
        setError(messageFromError(requestError, t('K12 Worker 不可用')));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      showSuccess(success);
      await load(true);
    } catch (requestError) {
      showError(messageFromError(requestError, t('请求失败')));
    } finally {
      setBusy(false);
    }
  };

  const canRunAutomation = !error && readiness?.ready === true;

  const emailColumns = [
    { title: t('邮箱'), dataIndex: 'email' },
    {
      title: t('状态'),
      dataIndex: 'status',
      render: (value) => <Tag color={statusColor(value)}>{value}</Tag>,
    },
    {
      title: t('验证码模式'),
      dataIndex: 'otpMode',
      render: (value) => value || 'auto',
    },
    {
      title: 'Sub2API',
      dataIndex: 'sub2apiAccount',
      render: (value) => value || '-',
    },
    { title: t('更新时间'), dataIndex: 'updatedAt', render: formatDate },
    {
      title: t('最后错误'),
      dataIndex: 'lastError',
      render: (value) => (
        <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 280 }}>
          {value || '-'}
        </Text>
      ),
    },
  ];

  const taskColumns = [
    {
      title: t('任务'),
      dataIndex: 'id',
      render: (value, record) => (
        <div>
          <Text code>{value}</Text>
          <div>
            <Text type='tertiary' size='small'>
              {record.kind || 'k12'}
            </Text>
          </div>
        </div>
      ),
    },
    { title: t('邮箱'), dataIndex: 'email' },
    {
      title: t('状态'),
      dataIndex: 'status',
      render: (value, record) => (
        <span>
          <Tag color={statusColor(value)}>{value}</Tag>
          {record.waitingOtp && <Tag>OTP</Tag>}
        </span>
      ),
    },
    {
      title: 'Workspace',
      dataIndex: 'workspaceIds',
      render: (value) => (
        <Text ellipsis={{ showTooltip: true }} style={{ maxWidth: 260 }}>
          {value?.join(', ') || '-'}
        </Text>
      ),
    },
    { title: t('更新时间'), dataIndex: 'updatedAt', render: formatDate },
    {
      title: t('操作'),
      render: (_, record) => {
        const active =
          record.status === 'queued' || record.status === 'running';
        const retryable =
          record.status === 'failed' || record.status === 'canceled';
        return (
          <div className='flex gap-1'>
            {active && (
              <Button
                size='small'
                type='tertiary'
                icon={<XCircle size={15} />}
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      API.post(
                        `/api/k12/tasks/${encodeURIComponent(record.id)}/cancel`,
                        {},
                        requestConfig,
                      ),
                    t('任务已取消'),
                  )
                }
              />
            )}
            {retryable && (
              <Button
                size='small'
                type='tertiary'
                icon={<RotateCcw size={15} />}
                disabled={busy || !canRunAutomation}
                onClick={() =>
                  void run(
                    () =>
                      API.post(
                        `/api/k12/tasks/${encodeURIComponent(record.id)}/retry`,
                        {},
                        requestConfig,
                      ),
                    t('任务已重新排队'),
                  )
                }
              />
            )}
            <Button
              size='small'
              type='tertiary'
              icon={<ShieldCheck size={15} />}
              disabled={busy || !record.accessTokenPreview}
              onClick={() =>
                void run(
                  () =>
                    API.post(
                      `/api/k12/tasks/${encodeURIComponent(record.id)}/check-at`,
                      {},
                      requestConfig,
                    ),
                  t('AT 检查完成'),
                )
              }
            />
            {record.status === 'success' && (
              <Button
                size='small'
                type='tertiary'
                icon={<Upload size={15} />}
                disabled={busy || !isRoot() || !record.accessTokenPreview}
                onClick={() =>
                  void run(
                    () =>
                      API.post(
                        `/api/k12/tasks/${encodeURIComponent(record.id)}/import-channel`,
                        {},
                        requestConfig,
                      ),
                    t('渠道已导入'),
                  )
                }
              />
            )}
          </div>
        );
      },
    },
  ];

  const saveConfig = () => {
    const payload = {
      ...configDraft,
      workspaceIds: String(configDraft.workspaceIdsText || '')
        .split(/[\r\n,;]+/)
        .map((item) => item.trim())
        .filter(Boolean),
      openaiProxyUrls: String(configDraft.openaiProxyUrlsText || '')
        .split(/[\r\n,;]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    };
    delete payload.workspaceIdsText;
    delete payload.openaiProxyUrlsText;
    return run(
      () => API.patch('/api/k12/config', payload, requestConfig),
      t('配置已保存'),
    );
  };

  const downloadBackup = () =>
    run(async () => {
      const response = await API.get('/api/k12/data/export', {
        ...requestConfig,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `new-api-k12-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    }, t('备份已导出'));

  const restoreBackup = (file) =>
    run(async () => {
      await API.post(
        '/api/k12/data/import',
        JSON.parse(await file.text()),
        requestConfig,
      );
    }, t('备份已恢复'));

  return (
    <div className='mt-[60px] px-2 pb-6'>
      <div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <Title heading={4} style={{ margin: 0 }}>
            K12 Automation
          </Title>
          <Tag color={error ? 'red' : 'green'}>
            {error ? t('离线') : t('在线')}
          </Tag>
          {!error && (
            <>
              <Tag color={readiness?.configurationReady ? 'green' : 'red'}>
                {readiness?.configurationReady ? t('配置就绪') : t('配置阻断')}
              </Tag>
              <Tag color={canRunAutomation ? 'blue' : 'grey'}>
                {canRunAutomation ? t('运行中') : t('只读')}
              </Tag>
            </>
          )}
        </div>
        <div className='flex items-center gap-2'>
          <Button
            icon={<RefreshCw size={16} />}
            loading={loading}
            onClick={() => void load()}
          />
          {isRoot() && (
            <>
              <Button
                icon={<Download size={16} />}
                disabled={busy || Boolean(error)}
                onClick={() => void downloadBackup()}
              >
                {t('备份')}
              </Button>
              <input
                ref={restoreInputRef}
                type='file'
                accept='application/json,.json'
                className='hidden'
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void restoreBackup(file);
                  event.target.value = '';
                }}
              />
              <Button
                icon={<Upload size={16} />}
                disabled={busy || Boolean(error)}
                onClick={() => restoreInputRef.current?.click()}
              >
                {t('恢复')}
              </Button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <Banner
          type='danger'
          icon={<XCircle size={18} />}
          description={error}
        />
      ) : (
        <Spin spinning={loading}>
          {!canRunAutomation && (
            <Banner
              className='mb-3'
              type='warning'
              icon={<ShieldCheck size={18} />}
              description={t(
                '自动化执行已被部署策略禁用，资源与状态查询仍可用。',
              )}
            />
          )}
          <Tabs type='line'>
            <Tabs.TabPane tab={t('概览')} itemKey='overview'>
              {readiness && (
                <div className='mb-3 divide-y rounded-lg border'>
                  {(readiness.checks || []).map((check) => (
                    <div
                      key={check.id}
                      className='grid min-h-10 grid-cols-[6rem_1fr] items-center gap-3 px-3 py-2'
                    >
                      <Tag
                        color={
                          check.status === 'pass'
                            ? 'green'
                            : check.status === 'block'
                              ? 'red'
                              : 'amber'
                        }
                      >
                        {check.status}
                      </Tag>
                      <Text>{check.message}</Text>
                    </div>
                  ))}
                </div>
              )}
              <MetricGrid
                title={t('邮箱池')}
                data={summary?.emails}
                fields={[
                  ['total', t('总数')],
                  ['free', t('空闲')],
                  ['running', t('运行中')],
                  ['success', t('成功')],
                  ['failed', t('失败')],
                  ['banned', t('封禁')],
                ]}
              />
              <MetricGrid
                title={t('任务')}
                data={summary?.tasks}
                fields={[
                  ['total', t('总数')],
                  ['queued', t('排队')],
                  ['running', t('运行中')],
                  ['success', t('成功')],
                  ['failed', t('失败')],
                  ['canceled', t('已取消')],
                ]}
              />
              <Button
                icon={<RotateCcw size={16} />}
                disabled={busy || !canRunAutomation}
                onClick={() =>
                  void run(
                    () =>
                      API.post(
                        '/api/k12/sub2api/refill/start',
                        {},
                        requestConfig,
                      ),
                    t('补号检查已启动'),
                  )
                }
              >
                {t('运行补号检查')}
              </Button>
            </Tabs.TabPane>

            <Tabs.TabPane tab={t('邮箱池')} itemKey='emails'>
              <Card className='mb-3' style={{ borderRadius: 8 }}>
                <div className='grid gap-2 md:grid-cols-[minmax(0,1fr)_160px_auto]'>
                  <TextArea
                    value={mailboxText}
                    onChange={setMailboxText}
                    autosize={{ minRows: 3, maxRows: 8 }}
                    placeholder={t('邮箱记录')}
                  />
                  <Select value={otpMode} onChange={setOtpMode}>
                    <Select.Option value='auto'>
                      {t('自动验证码')}
                    </Select.Option>
                    <Select.Option value='manual'>
                      {t('手动验证码')}
                    </Select.Option>
                  </Select>
                  <Button
                    icon={<Upload size={16} />}
                    disabled={busy || !mailboxText.trim()}
                    onClick={() =>
                      void run(
                        () =>
                          API.post(
                            '/api/k12/emails/import',
                            { text: mailboxText, otpMode },
                            requestConfig,
                          ),
                        t('邮箱已导入'),
                      ).then(() => setMailboxText(''))
                    }
                  >
                    {t('导入')}
                  </Button>
                </div>
              </Card>
              <div className='mb-2 flex justify-end gap-2'>
                <Button
                  type='danger'
                  icon={<Trash2 size={16} />}
                  disabled={busy || !selectedEmailIds.length}
                  onClick={() =>
                    void run(
                      () =>
                        API.post(
                          '/api/k12/emails/delete',
                          { ids: selectedEmailIds },
                          requestConfig,
                        ),
                      t('邮箱已删除'),
                    ).then(() => setSelectedEmailIds([]))
                  }
                >
                  {t('删除')}
                </Button>
                <Button
                  theme='solid'
                  icon={<Play size={16} />}
                  disabled={
                    busy || !selectedEmailIds.length || !canRunAutomation
                  }
                  onClick={() =>
                    void run(
                      () =>
                        API.post(
                          '/api/k12/tasks',
                          { emailIds: selectedEmailIds },
                          requestConfig,
                        ),
                      t('任务已创建'),
                    ).then(() => setSelectedEmailIds([]))
                  }
                >
                  {t('创建任务')}
                </Button>
              </div>
              <Table
                rowKey='id'
                columns={emailColumns}
                dataSource={emails}
                pagination={{ pageSize: 20 }}
                rowSelection={{
                  selectedRowKeys: selectedEmailIds,
                  onChange: setSelectedEmailIds,
                }}
                scroll={{ x: 1100 }}
              />
            </Tabs.TabPane>

            <Tabs.TabPane tab={t('任务')} itemKey='tasks'>
              <Table
                rowKey='id'
                columns={taskColumns}
                dataSource={tasks}
                pagination={{ pageSize: 20 }}
                scroll={{ x: 1100 }}
                expandedRowRender={(record) => (
                  <div className='max-h-72 overflow-auto font-mono text-xs'>
                    {record.waitingOtp && (
                      <div className='mb-2 flex max-w-md gap-2'>
                        <Input
                          value={otpCodes[record.id] || ''}
                          placeholder={record.waitingOtpLabel || t('验证码')}
                          onChange={(value) =>
                            setOtpCodes({ ...otpCodes, [record.id]: value })
                          }
                        />
                        <Button
                          theme='solid'
                          disabled={busy || !otpCodes[record.id]?.trim()}
                          onClick={() =>
                            void run(
                              () =>
                                API.post(
                                  `/api/k12/tasks/${encodeURIComponent(record.id)}/otp`,
                                  { code: otpCodes[record.id] },
                                  requestConfig,
                                ),
                              t('验证码已提交'),
                            )
                          }
                        >
                          {t('提交')}
                        </Button>
                      </div>
                    )}
                    {record.error && <Text type='danger'>{record.error}</Text>}
                    {(record.logs || []).map((log, index) => (
                      <div
                        key={`${log.at}-${index}`}
                        className='grid grid-cols-[170px_45px_1fr] gap-2 py-0.5'
                      >
                        <span>{formatDate(log.at)}</span>
                        <span>{log.level}</span>
                        <span>{log.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              />
            </Tabs.TabPane>

            <Tabs.TabPane tab={t('配置')} itemKey='config'>
              {!isRoot() ? (
                <Banner type='warning' description={t('需要 Root 权限')} />
              ) : configDraft ? (
                <Form layout='vertical'>
                  <div className='grid gap-x-4 md:grid-cols-2'>
                    <Form.Slot label='Workspace IDs'>
                      <TextArea
                        value={configDraft.workspaceIdsText}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            workspaceIdsText: value,
                          })
                        }
                        autosize={{ minRows: 4 }}
                      />
                    </Form.Slot>
                    <Form.Slot label={t('OpenAI 代理地址')}>
                      <TextArea
                        value={configDraft.openaiProxyUrlsText}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            openaiProxyUrlsText: value,
                          })
                        }
                        autosize={{ minRows: 4 }}
                      />
                    </Form.Slot>
                    <Form.Slot label={t('并发数')}>
                      <InputNumber
                        min={1}
                        max={10}
                        value={configDraft.taskConcurrency}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            taskConcurrency: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('Workspace 路由')}>
                      <Select
                        value={configDraft.route}
                        onChange={(value) =>
                          setConfigDraft({ ...configDraft, route: value })
                        }
                      >
                        <Select.Option value='request'>request</Select.Option>
                        <Select.Option value='accept'>accept</Select.Option>
                      </Select>
                    </Form.Slot>
                    <Form.Slot label='Sub2API URL'>
                      <Input
                        value={configDraft.sub2apiUrl}
                        onChange={(value) =>
                          setConfigDraft({ ...configDraft, sub2apiUrl: value })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label='Sub2API Email'>
                      <Input
                        value={configDraft.sub2apiEmail}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiEmail: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label='Sub2API Password'>
                      <Input
                        mode='password'
                        value={configDraft.sub2apiPassword}
                        placeholder={config?.sub2apiPasswordMasked || ''}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiPassword: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label='Sub2API Group'>
                      <Input
                        value={configDraft.sub2apiGroupName}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiGroupName: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('加入 Workspace')}>
                      <Switch
                        checked={configDraft.runWorkspaceJoin}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            runWorkspaceJoin: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('推送 Sub2API')}>
                      <Switch
                        checked={configDraft.runSub2Api}
                        onChange={(value) =>
                          setConfigDraft({ ...configDraft, runSub2Api: value })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('自动补号')}>
                      <Switch
                        checked={configDraft.sub2apiAutoRefillEnabled}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiAutoRefillEnabled: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('No refresh-token 模式')}>
                      <Switch
                        checked={configDraft.sub2apiNoRtMode}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiNoRtMode: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('补号阈值')}>
                      <InputNumber
                        min={0}
                        value={configDraft.sub2apiRefillThreshold}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiRefillThreshold: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('补号数量')}>
                      <InputNumber
                        min={1}
                        value={configDraft.sub2apiRefillEmailCount}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            sub2apiRefillEmailCount: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('默认密码')}>
                      <Input
                        mode='password'
                        value={configDraft.defaultPassword}
                        placeholder={config?.defaultPasswordMasked || ''}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            defaultPassword: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label='SMSBower API Key'>
                      <Input
                        mode='password'
                        value={configDraft.smsBowerApiKey}
                        placeholder={config?.smsBowerApiKeyMasked || ''}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            smsBowerApiKey: value,
                          })
                        }
                      />
                    </Form.Slot>
                    <Form.Slot label={t('接码 API URL')}>
                      <Input
                        value={configDraft.mailApiBaseUrl}
                        onChange={(value) =>
                          setConfigDraft({
                            ...configDraft,
                            mailApiBaseUrl: value,
                          })
                        }
                      />
                    </Form.Slot>
                  </div>
                  <Button
                    theme='solid'
                    icon={<Save size={16} />}
                    loading={busy}
                    onClick={() => void saveConfig()}
                  >
                    {t('保存')}
                  </Button>
                </Form>
              ) : null}
            </Tabs.TabPane>
          </Tabs>
        </Spin>
      )}
    </div>
  );
}
