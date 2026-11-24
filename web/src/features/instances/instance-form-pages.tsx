import { useParams } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/common'
import { NotFound } from '@/components/not-found'
import { PageHeader } from '@/components/page-header'
import { useInstance } from '@/api/queries'
import { useBackend } from '@/api/backends'
import { InstanceForm } from './instance-form'
import { useCanWrite } from './instance-actions'

function ReadOnlyNotice() {
  return <NotFound message="This backend's API key is read-only, so instances can't be changed." />
}

export function InstanceCreatePage() {
  const { backend } = useParams({ from: '/b/$backend' })
  const canWrite = useCanWrite(backend)
  const status = useBackend(backend)
  if (!status) return <Skeleton className="h-96 rounded-xl" />
  if (!canWrite) return <ReadOnlyNotice />
  return (
    <>
      <PageHeader title="New instance" description="Launch a vLLM server on this backend's GPUs." />
      <InstanceForm backend={backend} />
    </>
  )
}

export function InstanceEditPage() {
  const { backend, ref } = useParams({ from: '/b/$backend/instances/$ref/edit' })
  const canWrite = useCanWrite(backend)
  const status = useBackend(backend)
  const { data, error, isPending } = useInstance(backend, ref)
  if (!status) return <Skeleton className="h-96 rounded-xl" />
  if (!canWrite) return <ReadOnlyNotice />
  if (error) return <ErrorState error={error} />
  if (isPending || !data) return <Skeleton className="h-96 rounded-xl" />
  return (
    <>
      <PageHeader title={`Edit ${data.name}`} description={`Generation ${data.generation}`} />
      <InstanceForm backend={backend} instance={data} />
    </>
  )
}
