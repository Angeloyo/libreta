// Builds src/core/icons.json: the icons shapes can carry (`icon=bell`). A curated set, so the
// browser doesn't ship thousands: Lucide line icons (ISC) plus brand logos from Simple Icons (CC0).
//   node scripts/icons.ts
import { writeFileSync } from 'node:fs'
import { icons as lucide } from 'lucide'
import * as simple from 'simple-icons'

const LINES = `
  bell bell-off search settings sliders-horizontal filter menu ellipsis ellipsis-vertical x check plus minus
  pencil trash-2 copy clipboard share-2 download upload external-link link paperclip refresh-cw rotate-ccw
  undo-2 redo-2 maximize-2 minimize-2 eye eye-off lock lock-open key-round key shield shield-check
  log-in log-out user users user-plus circle-user house layout-dashboard layout-grid list table calendar
  clock timer hourglass history star heart thumbs-up thumbs-down bookmark flag tag gift award trophy
  smile frown message-square message-circle messages-square mail inbox send at-sign phone video mic
  camera image file file-text folder folder-open archive printer globe map-pin map navigation compass
  sun moon cloud zap flame sparkles bot brain rocket target lightbulb info circle-help circle-alert
  triangle-alert circle-check circle-x ban badge-check credit-card wallet banknote receipt shopping-cart
  shopping-bag package truck store dollar-sign euro percent chart-column chart-line chart-pie trending-up
  trending-down activity gauge server database hard-drive cpu memory-stick cloud-upload cloud-download
  network wifi router plug cable webhook workflow git-branch git-merge git-pull-request git-commit-horizontal
  git-fork code code-xml terminal bug test-tube box boxes container layers puzzle cog wrench hammer
  fingerprint scan-line qr-code smartphone tablet laptop monitor mouse-pointer-click keyboard toggle-left
  toggle-right square-check play pause square skip-forward volume-2 battery power arrow-right arrow-left
  arrow-up arrow-down chevron-right chevron-left chevron-down chevron-up move repeat shuffle split merge
  radio rss siren alarm-clock coffee book book-open graduation-cap briefcase building-2 factory landmark
  car plane train-front ship bike earth
`
const BRANDS = `
  github gitlab google apple android stripe figma notion linear discord x youtube whatsapp telegram docker
  kubernetes postgresql mysql redis mongodb supabase firebase vercel netlify cloudflare googlecloud react
  nextdotjs nodedotjs python typescript javascript anthropic claude shopify paypal sentry datadog grafana
  elasticsearch apachekafka rabbitmq graphql npm jira confluence zoom gmail googlecalendar intercom hubspot
  mixpanel posthog auth0 okta digitalocean nginx git rust go swift kotlin flutter tailwindcss vite bun deno
  prisma resend mailchimp airtable zapier n8n obsidian trello asana clickup miro linux ubuntu googlechrome
  safari firefox
`

const pascal = (name: string) => name.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase())
const out: Record<string, unknown> = {}
const missing: string[] = []
// Line icons: their elements, drawn with a stroke.
for (const name of LINES.split(/\s+/).filter(Boolean)) {
  const nodes = (lucide as Record<string, unknown>)[pascal(name)]
  if (nodes) out[name] = nodes
  else missing.push(name)
}
// Brand logos: one filled path.
for (const name of BRANDS.split(/\s+/).filter(Boolean)) {
  const icon = (simple as Record<string, { path: string } | undefined>)[`si${name[0].toUpperCase()}${name.slice(1)}`]
  if (!icon) missing.push(name)
  else out[name in out ? `${name}-logo` : name] = icon.path // x (close) is a line icon; the brand is x-logo
}
if (missing.length) throw new Error(`not found: ${missing.join(' ')}`)
writeFileSync('src/core/icons.json', JSON.stringify(out))
console.log(`wrote src/core/icons.json: ${Object.keys(out).length} icons`)
