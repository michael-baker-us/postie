import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { storage } from '../server/storage.ts'
import { select } from '../server/select.ts'
import { runsAt } from '../server/runnerStore.ts'
import { flatten, selected, type Entry, type Execution } from '../src/model.ts'
import { restoreLayout, runRequests, type Profile } from '../src/runner/profiles.ts'
import { parseRunData } from '../src/runner/runData.ts'
import type { ReportContext } from '../src/runner/report/html.ts'
import { fileInput, readJSON, rows, overrides } from './files.ts'
import type { Options } from './options.ts'

export async function openWorkspace(options: Options) {
  const { workspace: directory, target } = options
  if (options.command === 'run' && fileInput(target)) {
    const { importFile } = await import('../server/collectionFormat.ts')
    const collection = importFile(readJSON(target))
    if (!collection.item) throw Error('Expected a collection in ' + target)
    return {
      collections: [collection],
      environments: [],
      profiles: [],
      runner: runsAt(directory),
      file: true,
    }
  }
  const { collections, environments } = storage(directory, { readOnly: true }).load()
  const runner = runsAt(directory)
  if (!collections.every((c) => Array.isArray(c.item))) throw Error('Invalid collection tree.')
  const profiles = runner({ action: 'list' })
  return { collections, environments, profiles, runner, file: false }
}
type Workspace = Awaited<ReturnType<typeof openWorkspace>>

export function inventory(ws: Workspace) {
  const rows = flatten(ws.collections).map(({ node, parents }) => ({
    type: !parents.length ? 'collection' : node.item ? 'folder' : 'request',
    id: node.id,
    name: node.name,
    path: parents.map((p) => p.name).join(' / '),
  }))
  for (const { id, name } of ws.environments) rows.push({ type: 'environment', id, name, path: '' })
  for (const { id, name } of ws.profiles) rows.push({ type: 'config', id, name, path: '' })
  return rows
}

function saved(entries: Entry[], id: string, kind: string) {
  const entry = entries.find((e) => e.id === id)
  if (!entry) throw Error('Missing saved ' + kind + ' with ID ' + id + '.')
  return entry
}

function folders(collection: Entry) {
  return flatten(collection.item ?? [])
    .filter(({ node }) => node.item)
    .map(({ node }) => node)
}

function resolveProfile(ws: Workspace, profile: Profile) {
  const collection = saved(ws.collections, profile.collectionId, 'collection')
  const folder = profile.folderId ? saved(folders(collection), profile.folderId, 'folder') : undefined
  const scope = folder ?? collection
  const order = restoreLayout(scope, profile.layout)
  const paths = runRequests(order ?? scope)
  const included = new Set(profile.selected)
  const ids = new Set(paths.map(({ node }) => node.id).filter((id) => included.has(id)))
  if (ids.size !== included.size || ids.size !== profile.selected.length)
    throw Error(
      'Missing or duplicate request in configuration "' + profile.name + '". Review it in Runner.',
    )
  return { collection, folderName: folder?.name, paths, ids, custom: !!order }
}

function checkRequest(node: Entry) {
  const r = node.request
  if (
    !r ||
    typeof r.method !== 'string' ||
    !r.method.trim() ||
    typeof r.url !== 'string' ||
    !r.url.trim()
  )
    throw Error('Missing method or URL on request "' + node.name + '".')
  if (r.header !== undefined && !Array.isArray(r.header))
    throw Error('Invalid headers on "' + node.name + '".')
}

function validateIdentity(ws: Workspace) {
  const ids = new Set<string>()
  for (const { node } of flatten([...ws.collections, ...ws.environments])) {
    if (
      typeof node.id !== 'string' ||
      !node.id ||
      ids.has(node.id) ||
      typeof node.name !== 'string' ||
      !node.name.trim()
    )
      throw Error('Missing name or invalid or duplicate ID: ' + node.id)
    ids.add(node.id)
  }
}
export function validate(ws: Workspace) {
  validateIdentity(ws)
  for (const collection of ws.collections) {
    for (const { node } of flatten(collection.item ?? [])) if (!node.item) checkRequest(node)
  }
  for (const env of ws.environments)
    if (!Array.isArray(env.values)) throw Error('Invalid environment "' + env.name + '".')
  for (const profile of ws.profiles) {
    resolveProfile(ws, profile)
    if (profile.envId) saved(ws.environments, profile.envId, 'environment')
  }
}

function resolveTarget(ws: Workspace, options: Options) {
  if (options.config) {
    const profile = select(ws.profiles, options.config, 'configuration')
    return { ...resolveProfile(ws, profile), profile }
  }
  if (options.command === 'send') {
    const roots = options.collection
      ? [select(ws.collections, options.collection, 'collection')]
      : ws.collections
    const requests = flatten(roots).filter(({ node }) => node.request)
    const request = select(
      requests.map(({ node }) => node),
      options.target,
      'request',
    )
    const path = requests.find(({ node }) => node === request)!
    return {
      collection: path.parents[0],
      folderName: undefined,
      paths: [path],
      ids: new Set([request.id]),
      custom: false,
    }
  }
  const collection = ws.file ? ws.collections[0] : select(ws.collections, options.target, 'collection')
  const candidates = options.folder ? folders(collection) : []
  const chosen = options.folder?.map((name) => select(candidates, name, 'folder')) ?? []
  const paths = runRequests(collection).filter(
    ({ parents }) => !chosen.length || parents.some((parent) => chosen.includes(parent)),
  )
  return {
    collection,
    folderName: chosen.map((f) => f.name).join(', ') || undefined,
    paths,
    ids: new Set(paths.map((p) => p.node.id)),
    custom: false,
  }
}

export async function planRun(ws: Workspace, options: Options) {
  // A duplicate ID could cause selection of a second request outside the requested folder.
  validateIdentity(ws)
  const target = resolveTarget(ws, options)
  const { collection, folderName, paths, ids, custom } = target
  const profile = 'profile' in target ? target.profile : undefined
  if (!ids.size) throw Error('No requests to run.')
  for (const { node } of paths) {
    if (!ids.has(node.id)) continue
    checkRequest(node)
    const body = node.request?.body
    if (
      !options['dry-run'] &&
      body &&
      !body.disabled &&
      (body.mode === 'file' ||
        (body.mode === 'formdata' &&
          body.formdata?.some(
            (field: { disabled?: boolean; type?: string }) => !field.disabled && field.type === 'file',
          )))
    )
      throw Error(
        'File upload in "' +
          node.name +
          '". Use postie newman ' +
          (ws.file ? 'run' : 'saved') +
          ' with --working-dir and --no-insecure-file-read.',
      )
  }
  let environment: Entry | undefined
  const envFile = fileInput(options.environment)
  if (envFile) {
    const { importFile } = await import('../server/collectionFormat.ts')
    environment = importFile(readJSON(options.environment!))
    if (!environment.values) throw Error('Expected an environment JSON file.')
  } else if (options.environment)
    environment = select(ws.environments, options.environment, 'environment')
  else if (profile?.envId) environment = saved(ws.environments, profile.envId, 'environment')
  const envVars = overrides(options['env-var'])
  if (envVars.length) {
    const keys = new Set(envVars.map((r) => r.key))
    environment = {
      id: 'cli',
      name: 'CLI overrides',
      ...environment,
      values: [
        ...(environment?.values ?? []).filter((v) => !keys.has(v.key)),
        ...new Map(envVars.map((r) => [r.key, r])).values(),
      ],
    }
  }
  const globalVars = [
    ...(options.globals ? rows(options.globals) : []),
    ...overrides(options['global-var']),
  ]
  const cookies = options['cookie-jar'] ? readJSON(options['cookie-jar']) : undefined
  if (options['cookie-jar'] && !Array.isArray(cookies?.cookies))
    throw Error('Expected a serialized cookie jar.')
  if (profile?.fileName && !options.data)
    throw Error('Reattach "' + profile.fileName + '" using --data <path>.')
  const data = options.data
    ? await parseRunData(options.data, readFileSync(options.data, 'utf8'))
    : undefined
  const fileChanged = options.data && basename(options.data) !== profile?.fileName
  const iterations = options.iterations ?? (fileChanged ? data?.length : profile?.iterations) ?? 1
  if (iterations > 1000) throw Error('Too many rows. Choose up to 1000 iterations with --iterations.')
  const delay = options.delay ?? profile?.delay ?? 0
  const stop = options.stop ?? profile?.stop ?? false
  if (
    profile &&
    options.record &&
    (envFile ||
      envVars.length ||
      globalVars.length ||
      cookies ||
      options['ignore-redirects'] ||
      fileChanged ||
      iterations !== profile.iterations ||
      delay !== profile.delay ||
      stop !== profile.stop ||
      (environment?.id ?? '') !== profile.envId)
  )
    throw Error('Use the saved configuration without overrides to record history.')
  const input: Execution = {
    collection:
      !profile && !options.folder && options.command === 'run'
        ? collection
        : selected(collection, ids, Object.create(null)),
    environment,
    iterations,
    delay,
    stop,
    data,
    timeout: options.requestTimeout,
    cookies,
    redirects: !options['ignore-redirects'],
    runOrder: custom ? [...ids] : undefined,
    // Keep the worker from sending potentially large bodies back to the CLI
    // when it only needs timing and assertion results.
    runDetails: options.reports.includes('html')
      ? (profile?.details ?? { request: 'all', response: 'all' })
      : options.command === 'send' && !options.json && !options.silent && !options.summary
        ? undefined
        : { request: 'none', response: 'none' },
  }
  const context: ReportContext = {
    name: profile?.name,
    collection: collection.name,
    folder: folderName,
    environment: environment?.name ?? 'No environment',
    iterations,
    paths: paths.filter(({ node }) => ids.has(node.id)),
  }
  return { input, context, profile, collection, globalVars, expected: iterations * ids.size }
}
