import petstore from './petstore.openapi.yaml?raw'
import { parseSpec, specInfo } from '../server/openapi.ts'

const store = new Map([
  [
    'storefront.openapi.yaml',
    `openapi: 3.0.3
info:
  title: Storefront API
  version: 1.0.0
  description: Browse products and manage your store catalog.
servers:
  - url: https://postie.invalid/demo
paths:
  /products:
    get:
      tags: [Products]
      summary: List products
      parameters:
        - name: limit
          in: query
          schema: {type: integer, default: 10}
      responses:
        '200':
          description: Products matching your filters.
          content:
            application/json:
              example: {data: [{id: 1, name: Coffee}]}
    post:
      tags: [Products]
      summary: Create a product
      requestBody:
        required: true
        content:
          application/json:
            schema: {$ref: '#/components/schemas/Product'}
      responses:
        '201': {description: Product created}
  /products/{id}:
    get:
      tags: [Products]
      summary: Get product by ID
      parameters:
        - {name: id, in: path, required: true, schema: {type: integer}, example: 1}
      responses:
        '200':
          description: Product details
          content:
            application/json:
              schema: {$ref: '#/components/schemas/Product'}
        '404': {description: Product not found}
components:
  schemas:
    Product:
      type: object
      required: [name, price]
      properties:
        name: {type: string, example: Coffee}
        price: {type: number, example: 12.5}
`,
  ],
  ['petstore.openapi.yaml', petstore],
])
export function demoSpecs({ action, source, file }: { action: string; source: string; file: string }) {
  if (action === 'list' || action === 'search')
    return [...store].map(([name, text]) => specInfo(name, parseSpec(text), action === 'search'))
  if (action === 'import') {
    const doc = parseSpec(source)
    const name = crypto.randomUUID().slice(0, 8) + '.openapi.yaml'
    store.set(name, source)
    return specInfo(name, doc)
  }
  if (action === 'delete') {
    store.delete(file)
    return {}
  }
  const text = store.get(file)!
  return { source: text, doc: parseSpec(text) }
}
