import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { useIssueLicense } from '../api/handlers/licenseHandler'

export function LicenseIssueForm({ onSuccess, onCancel }: { onSuccess: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const issueMutation = useIssueLicense()
  const [result, setResult] = useState<{
    license_key: string
    payload: Record<string, unknown>
    signature: string
  } | null>(null)

  const issueSchema = z.object({
    customer_name: z.string().min(1, t('issueForm.customerNameRequired')).max(255),
    product_code: z.string().min(1).max(100),
    edition: z.string().min(1).max(50),
    max_nodes: z.coerce.number().int().min(1, t('issueForm.maxNodesRequired')).max(10000),
    max_gpus: z.coerce.number().int().min(0).max(10000),
    max_activations: z.coerce.number().int().min(1).max(100),
    activation_mode: z.enum(['online', 'offline', 'hybrid']),
    binding_policy: z.enum(['cluster', 'fingerprint', 'hybrid']),
    valid_from: z.string().optional(),
    expires_at: z.string().min(1, t('issueForm.expiresAtRequired')),
    cluster_id: z.string().max(64).optional(),
    grace_period_days: z.coerce.number().int().min(0).max(90),
    online_lease_ttl_hours: z.coerce.number().int().min(1).max(720),
    offline_lease_ttl_days: z.coerce.number().int().min(1).max(365),
  })

  type IssueForm = z.infer<typeof issueSchema>

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<IssueForm>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      product_code: 'naviam',
      edition: 'enterprise',
      max_nodes: 10,
      max_gpus: 0,
      max_activations: 1,
      activation_mode: 'hybrid',
      binding_policy: 'hybrid',
      grace_period_days: 7,
      online_lease_ttl_hours: 24,
      offline_lease_ttl_days: 30,
    },
  })

  const onSubmit = (data: IssueForm) => {
    issueMutation.mutate(
      {
        ...data,
        valid_from: data.valid_from?.trim() || null,
        cluster_id: data.cluster_id?.trim() || null,
      },
      {
        onSuccess: (res: any) => {
          setResult(res)
        },
      },
    )
  }

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
  }

  const handleDownload = () => {
    if (!result) return
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${result.license_key}.license`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (result) {
    return (
      <div>
        <div className="result-box">
          <h4>{t('issueForm.issueSuccess')}</h4>
          <div className="key-display">
            <span>{result.license_key}</span>
            <button
              className="copy-btn"
              onClick={() => handleCopy(result.license_key)}
            >
              {t('common.copy')}
            </button>
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <button className="btn btn-secondary btn-small" onClick={handleDownload}>
            {t('issueForm.downloadFile')}
          </button>
        </div>
        <div style={{ marginTop: 16, textAlign: 'right' }}>
          <button className="btn btn-primary btn-small" onClick={onSuccess}>
            {t('issueForm.done')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      {/* ── 基本信息 ── */}
      <div className="form-group">
        <label>{t('issueForm.customerName')} *</label>
        <input
          className={`form-input ${errors.customer_name ? 'error' : ''}`}
          placeholder={t('issueForm.customerNamePlaceholder')}
          {...register('customer_name')}
        />
        {errors.customer_name && (
          <p className="error-text">{errors.customer_name.message}</p>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label>{t('issueForm.productCode')}</label>
          <input className="form-input" {...register('product_code')} />
        </div>
        <div className="form-group">
          <label>{t('issueForm.edition')}</label>
          <input className="form-input" {...register('edition')} />
        </div>
      </div>

      {/* ── 容量限制 ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label>{t('issueForm.maxNodes')} *</label>
          <input
            type="number"
            className={`form-input ${errors.max_nodes ? 'error' : ''}`}
            {...register('max_nodes')}
          />
          {errors.max_nodes && (
            <p className="error-text">{errors.max_nodes.message}</p>
          )}
        </div>
        <div className="form-group">
          <label>{t('issueForm.maxGpus')}</label>
          <input type="number" className="form-input" {...register('max_gpus')} />
        </div>
        <div className="form-group">
          <label>{t('issueForm.maxActivations')}</label>
          <input type="number" className="form-input" {...register('max_activations')} />
        </div>
      </div>

      {/* ── 激活策略 ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label>{t('issueForm.activationMode')}</label>
          <select className="form-input" {...register('activation_mode')}>
            <option value="hybrid">{t('issueForm.modeHybrid')}</option>
            <option value="online">{t('issueForm.modeOnline')}</option>
            <option value="offline">{t('issueForm.modeOffline')}</option>
          </select>
        </div>
        <div className="form-group">
          <label>{t('issueForm.bindingPolicy')}</label>
          <select className="form-input" {...register('binding_policy')}>
            <option value="hybrid">{t('issueForm.policyHybrid')}</option>
            <option value="cluster">{t('issueForm.policyCluster')}</option>
            <option value="fingerprint">{t('issueForm.policyFingerprint')}</option>
          </select>
        </div>
      </div>

      {/* ── 时间 ── */}
      <div className="form-group">
        <label>{t('issueForm.validFrom')}</label>
        <input
          type="datetime-local"
          className="form-input"
          {...register('valid_from')}
        />
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
          {t('issueForm.validFromHint')}
        </p>
      </div>

      <div className="form-group">
        <label>{t('issueForm.expiresAt')} *</label>
        <input
          type="datetime-local"
          className={`form-input ${errors.expires_at ? 'error' : ''}`}
          {...register('expires_at')}
        />
        {errors.expires_at && (
          <p className="error-text">{errors.expires_at.message}</p>
        )}
      </div>

      <div className="form-group">
        <label>{t('issueForm.clusterId')}</label>
        <input
          className="form-input"
          placeholder={t('issueForm.clusterIdPlaceholder')}
          {...register('cluster_id')}
        />
      </div>

      {/* ── Lease 策略 ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label>{t('issueForm.gracePeriodDays')}</label>
          <input type="number" className="form-input" {...register('grace_period_days')} />
        </div>
        <div className="form-group">
          <label>{t('issueForm.onlineLeaseTtlHours')}</label>
          <input type="number" className="form-input" {...register('online_lease_ttl_hours')} />
        </div>
        <div className="form-group">
          <label>{t('issueForm.offlineLeaseTtlDays')}</label>
          <input type="number" className="form-input" {...register('offline_lease_ttl_days')} />
        </div>
      </div>

      {issueMutation.isError && (
        <p className="error-text" style={{ marginBottom: 16 }}>
          {(issueMutation.error as Error).message}
        </p>
      )}

      <div className="modal-footer" style={{ padding: '16px 0 0' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onCancel}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={issueMutation.isPending}
        >
          {issueMutation.isPending ? <span className="loading" /> : t('issueForm.issueButton')}
        </button>
      </div>
    </form>
  )
}
