import { useParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'
import { isTemplateId } from '@/program/templates'
import { useTemplateNames } from './builder-format'

// Faqja e programit (V103, bordi "Faqja e programit"): skeleti i Valës 1; tiketi W1-04 e plotëson me
// "Për kë është", "Si ecën", "Java tipike", "Setet në javë" dhe fletën "Ndërro programin".

export function ProgramDetailPage() {
  const { t } = useI18n()
  const names = useTemplateNames()
  const { templateId } = useParams()
  const id = isTemplateId(templateId) ? templateId : null
  return <BackHeader title={id ? names.program[id] : t('builder.programmes.title')} back={t('builder.programmes.title')} fallback="/programet" />
}
