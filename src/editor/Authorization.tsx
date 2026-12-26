import type { Auth, Row } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { VariableInput } from './VariableInput'

export function Authorization({ auth, change }: { auth?: Auth; change: (a?: Auth) => void }) {
  const types: Record<string, string> = {
    inherit: 'Inherit auth from parent',
    noauth: 'No Auth',
    bearer: 'Bearer Token',
    basic: 'Basic Auth',
    apikey: 'API Key',
  }
  const type = auth?.type || 'inherit'
  const entries: Row[] = auth?.[type] || []
  const fields: Record<string, string[]> = {
    bearer: ['token'],
    basic: ['username', 'password'],
    apikey: ['key', 'value', 'in'],
  }
  function set(key: string, value: string) {
    change({ type, [type]: [...entries.filter((r) => r.key !== key), { key, value, type: 'string' }] })
  }
  return (
    <div className="auth">
      <label>
        Auth Type
        <Dropdown
          label="Auth Type"
          options={Object.entries(types[type] ? types : { [type]: type, ...types })}
          value={type}
          change={(type) => {
            change(
              type === 'inherit'
                ? undefined
                : { type, [type]: type === 'apikey' ? [{ key: 'in', value: 'header' }] : [] },
            )
          }}
        />
      </label>
      <div>
        {!fields[type] && (
          <p>
            {type === 'inherit'
              ? 'Use the authorization configured on the parent folder or collection.'
              : type === 'noauth'
                ? 'No authorization will be added.'
                : 'Using imported ' + type + ' configuration.'}
          </p>
        )}
        {fields[type]?.map((key) => {
          const value = entries.find((r) => r.key === key)?.value || ''
          return (
            <label key={key}>
              {key === 'in' ? 'Add to' : key}
              {key === 'in' ? (
                <Dropdown
                  label="Add to"
                  value={value || 'header'}
                  change={(v) => set(key, v)}
                  options={[
                    ['header', 'Header'],
                    ['query', 'Query Params'],
                  ]}
                />
              ) : (
                <VariableInput
                  type={['token', 'password', 'value'].includes(key) ? 'password' : 'text'}
                  value={value}
                  change={(value) => set(key, value)}
                  placeholder="{{variable}}"
                />
              )}
            </label>
          )
        })}
      </div>
    </div>
  )
}
