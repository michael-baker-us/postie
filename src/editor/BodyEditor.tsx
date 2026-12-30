import { AlignLeft } from 'lucide-react'
import { useState } from 'react'
import type { RequestBody } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { BodySearchButton } from './BodySearch'
import { Code } from './Code'
import { formats } from './contentType'
import type { UpdateRequest } from './editorTypes'
import { Rows } from './Rows'

export function BodyEditor({
  body,
  previousBody,
  update,
  message,
}: {
  body?: RequestBody
  previousBody: React.RefObject<RequestBody | undefined>
  update: UpdateRequest
  message: (text: string) => void
}) {
  const [search, setSearch] = useState(0)
  function selectBody(mode: string) {
    setSearch(0)
    if (mode === 'none') {
      previousBody.current = body
      update({ body: undefined })
      return
    }
    const source = body ?? previousBody.current
    update({
      body: {
        ...source,
        mode,
        ...(source?.disabled ? { disabled: false } : {}),
        ...(mode === 'raw' && !source?.options?.raw
          ? { options: { ...source?.options, raw: { language: 'json' } } }
          : {}),
      },
    })
  }
  const mode = body?.mode || 'none'
  const language = body?.options?.raw?.language || 'text'
  return (
    <div className="bodyeditor">
      <div className="payloadToolbar modes">
        <div className="segmented bodyModes" role="radiogroup" aria-label="Body type">
          {['none', 'formdata', 'urlencoded', 'raw'].map((m) => (
            <label key={m} className={mode === m ? 'chosen' : undefined}>
              <input
                type="radio"
                name="bodyMode"
                aria-label={m === 'urlencoded' ? 'x-www-form-urlencoded' : undefined}
                value={m}
                checked={mode === m}
                onChange={() => selectBody(m)}
              />
              {m === 'urlencoded' && <span className="encodingPrefix">x-www-form-</span>}
              {m === 'formdata' ? 'form-data' : m}
            </label>
          ))}
        </div>
        {mode === 'raw' && (
          <div className="payloadActions">
            <Dropdown
              label="Body format"
              options={Object.keys(formats).map((key) => [key, key.toUpperCase()])}
              value={language}
              change={(language) =>
                update({
                  body: {
                    ...body!,
                    options: { ...body?.options, raw: { ...body?.options?.raw, language } },
                  },
                })
              }
            >
              {language.toUpperCase()}
            </Dropdown>
            {language === 'json' && (
              <button
                data-tip="Beautify JSON"
                aria-label="Beautify"
                onClick={() => {
                  try {
                    update({
                      body: {
                        ...body!,
                        raw: JSON.stringify(JSON.parse(body?.raw || ''), null, 2),
                      },
                    })
                  } catch {
                    message('Cannot beautify this body. Check the JSON syntax.')
                  }
                }}
              >
                <AlignLeft aria-hidden />
                Beautify
              </button>
            )}
            <BodySearchButton subject="request" onClick={() => setSearch((v) => v + 1)} />
          </div>
        )}
      </div>
      {mode === 'none' ? (
        <p className="center">This request does not have a body.</p>
      ) : mode === 'raw' ? (
        <Code
          variables
          search={search}
          searchSubject="request"
          language={language}
          value={body?.raw || ''}
          change={(raw) => update({ body: { ...body!, raw } })}
        />
      ) : ['formdata', 'urlencoded'].includes(mode) ? (
        <Rows
          rows={body?.[mode]}
          label="Fields"
          change={(rows) => update({ body: { ...body!, [mode]: rows } })}
        />
      ) : (
        <p>Imported {mode} body. Local file access is disabled.</p>
      )}
    </div>
  )
}
