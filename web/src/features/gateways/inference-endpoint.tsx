import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Terminal } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CopyButton, Mono } from '@/components/common'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { gatewayFeatures } from '@/api/gateways'
import type { GatewayStatus, GwCapability, GwModel } from '@/api/gateway-types'
import { cn } from '@/lib/utils'
import {
  CAPABILITIES,
  CAPABILITY_LABEL,
  inferenceUrl,
  modelCapabilities,
  quickStartSnippets,
  type SnippetLang,
} from './gateway-utils'

/** Where clients point their OpenAI SDK, with a copy button; a hint when not configured. */
export function InferenceEndpoint({ gateway, compact = false }: { gateway: GatewayStatus | undefined; compact?: boolean }) {
  const url = inferenceUrl(gateway)
  if (!url) {
    return compact ? (
      <span className="text-muted-foreground text-xs">Inference endpoint not configured</span>
    ) : (
      <span className="text-muted-foreground">
        Not configured
        <span className="block text-xs">
          Set <code className="font-mono">public_url</code> for this gateway in the control plane config.
        </span>
      </span>
    )
  }
  return (
    <span className={cn('flex min-w-0 gap-1', compact ? 'items-center' : 'items-start')}>
      <Mono className={compact ? 'truncate' : 'break-all'}>{url}</Mono>
      <CopyButton value={url} label="Copy inference endpoint" />
    </span>
  )
}

const LANGS: { value: SnippetLang; label: string }[] = [
  { value: 'curl', label: 'curl' },
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
]

/** Copy-ready client snippets; collapsed by default. Hidden when the endpoint is not configured. */
export function QuickStart({ gateway, models }: { gateway: GatewayStatus; models: GwModel[] | undefined }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<GwCapability>('chat')
  const url = inferenceUrl(gateway)
  if (!url) return null
  const media = gatewayFeatures(gateway).media
  const enabled = (models ?? []).filter((m) => m.enabled)
  // Offer the capabilities some enabled model has; chat when nothing is published yet.
  const offered = media ? CAPABILITIES.filter((c) => enabled.some((m) => modelCapabilities(m).includes(c))) : []
  const capability: GwCapability = offered.includes(picked) ? picked : (offered[0] ?? 'chat')
  const model =
    enabled.find((m) => !media || modelCapabilities(m).includes(capability))?.public_name ?? '<model>'
  const snippets = quickStartSnippets(url, model, capability)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="gap-0 py-0">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full items-center gap-2 px-4 py-4 text-left">
            <Terminal className="text-muted-foreground size-4" />
            <CardHeader className="flex-1 gap-0.5 px-0">
              <CardTitle>Quick start</CardTitle>
              <CardDescription>
                {media
                  ? 'Call the gateway with an OpenAI-compatible client (Responses, Images, Speech)'
                  : 'Call the gateway with an OpenAI-compatible client (Responses API)'}
              </CardDescription>
            </CardHeader>
            <ChevronRight className={cn('text-muted-foreground size-4 transition-transform', open && 'rotate-90')} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-3 px-4 pb-4">
            {offered.length > 1 && (
              <ToggleGroup
                type="single"
                size="sm"
                variant="outline"
                value={capability}
                onValueChange={(v) => v && setPicked(v as GwCapability)}
                aria-label="Capability"
              >
                {offered.map((c) => (
                  <ToggleGroupItem key={c} value={c} className="px-3">
                    {CAPABILITY_LABEL[c]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
            <Tabs defaultValue="curl">
              <TabsList>
                {LANGS.map((l) => (
                  <TabsTrigger key={l.value} value={l.value}>
                    {l.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {LANGS.map((l) => (
                <TabsContent key={l.value} value={l.value}>
                  <div className="bg-muted relative rounded-md">
                    <pre className="overflow-x-auto p-3 pr-10 font-mono text-xs leading-relaxed">{snippets[l.value]}</pre>
                    <div className="absolute top-2 right-2">
                      <CopyButton value={snippets[l.value]} label="Copy snippet" />
                    </div>
                  </div>
                </TabsContent>
              ))}
            </Tabs>
            <p className="text-muted-foreground text-xs">
              Replace the key with one from{' '}
              <Link to="/g/$gateway/keys" params={{ gateway: gateway.id }} className="underline">
                API keys
              </Link>
              ; it must be granted the model.{' '}
              {model === '<model>' ? (
                <>
                  No model is published yet; see{' '}
                  <Link to="/g/$gateway/models" params={{ gateway: gateway.id }} className="underline">
                    Models
                  </Link>
                  .
                </>
              ) : (
                <>
                  <span className="font-mono">GET {url}/models</span> lists the models a key can use.
                </>
              )}
            </p>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}
