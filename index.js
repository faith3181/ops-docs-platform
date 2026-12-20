import { API_PREFIX, createApiHandler } from './src/routes.js'
import { DocsService } from './src/service.js'
import { createToolDefinitions } from './src/tools.js'

export const inject = ['tools', 'webServer']

export async function apply(ctx) {
  const service = new DocsService(ctx)
  await service.init()

  for (const tool of createToolDefinitions(service)) {
    ctx.effect(() => ctx.tools.register(tool))
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    auth: 'required',
    handler: createApiHandler(service),
  }))
}
