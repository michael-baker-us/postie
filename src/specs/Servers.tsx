import { useState } from 'react'
import { Dropdown } from '../ui/Dropdown'
import { serverBase } from './generate'
import { array, entries, serverURL, text, type Node } from './openapi'
import { Description } from './Documentation'

export function useServers(urls: string[], definitions: unknown, label: string) {
  const [index, select] = useState(0)
  const [values, setValues] = useState<Record<string, string>>({})
  const [edit, toggle] = useState(false)
  const list = array(definitions).filter((s) => text(s?.url))
  const item = list[index]
  const url = item ? serverURL(item, values) : urls[index]
  const variables = entries(item?.variables)
  const control = (
    <div className="specServers">
      <div className="specLine">
        <Dropdown
          label={label}
          value={String(index)}
          options={urls.map((s, i) => [String(i), serverBase(index === i ? url : s)])}
          change={(key) => {
            select(Number(key))
            setValues({})
          }}
        />
        {!!variables.length && (
          <button className="soft" aria-expanded={edit} onClick={() => toggle(!edit)}>
            Variables
          </button>
        )}
      </div>
      <Description value={item?.description} />
      {edit && !!variables.length && (
        <div className="specVariables">
          {variables.map(([key, v]) => {
            const value = Object.hasOwn(values, key) ? values[key] : String(v?.default ?? '')
            const options = array(v?.enum).map(String)
            const change = (next: string) => setValues({ ...values, [key]: next })
            return (
              <div className="specLine" key={key}>
                <code>{key}</code>
                {options.length ? (
                  <Dropdown
                    label={'Server variable ' + key}
                    value={value}
                    options={options}
                    change={change}
                  />
                ) : (
                  <input
                    aria-label={'Server variable ' + key}
                    value={value}
                    onChange={(e) => change(e.target.value)}
                  />
                )}
                {text(v?.description)}
              </div>
            )
          })}
          <div className="specLine">
            <code>{serverBase(url)}</code>
            <button className="blue" onClick={() => setValues({})}>
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  )
  return { url, control }
}
