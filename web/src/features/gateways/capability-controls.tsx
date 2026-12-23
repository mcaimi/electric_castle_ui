import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { GwCapability } from '@/api/gateway-types'
import { cn } from '@/lib/utils'
import { CAPABILITIES, CAPABILITY_LABEL, sortCapabilities } from './gateway-utils'

/** Multi-select of model capabilities (chat, image, speech). */
export function CapabilityToggle({
  value,
  onChange,
  id,
  invalid,
}: {
  value: GwCapability[]
  onChange: (value: GwCapability[]) => void
  id?: string
  invalid?: boolean
}) {
  return (
    <ToggleGroup
      id={id}
      type="multiple"
      variant="outline"
      value={value}
      onValueChange={(v) => onChange(sortCapabilities(v as GwCapability[]))}
      aria-invalid={invalid}
      aria-label="Capabilities"
    >
      {CAPABILITIES.map((c) => (
        <ToggleGroupItem key={c} value={c} className="px-3">
          {CAPABILITY_LABEL[c]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Small outline badges listing a model's capabilities. */
export function CapabilityBadges({ capabilities, className }: { capabilities: GwCapability[]; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap gap-1', className)}>
      {capabilities.map((c) => (
        <Badge key={c} variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
          {c}
        </Badge>
      ))}
    </span>
  )
}
