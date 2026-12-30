# Postie in action

The built-in **Storefront API** runs on your machine. Let’s find a piece of electronics under $100, fetch its details, and check the price. No API key, credit card, or actual keyboard purchase required.

This walkthrough edits two sample request files. To keep your checkout clean, [set `POSTIE_HOME`](guide.md#run-locally) to an empty directory before starting Postie. Use the same directory for Newman.

## 1. Find the right ID

Open **Storefront API → Products → Get all products**, select **Development**, and click **Send**. The response includes headphones, a mechanical keyboard, and a backpack. Today the keyboard is second. Tomorrow somebody adds a mouse.

1. Click **Capture value** in the response toolbar. Search for `.id` and select any product ID, even the backpack’s `data[2].id`.
2. Choose **Conditions** and set `category` **equals** `Electronics`. Click **Add condition** and set `price` **less than** `100`. Leave **Match all** selected.
3. Name the variable `productId`, keep **Environment · Development** and **Auto-update** selected, then click **Save variable**.

![Postie highlights the mechanical keyboard’s ID in the JSON while the capture panel previews one match for both conditions.](images/capture.png)

The preview finds **Mechanical Keyboard**, ID **2**, at **$89.95**. The rule checks each successful response, even if the products change order. If that new mouse also qualifies, Postie keeps the previous value by default. [You can change how it handles multiple matches.](guide.md#find-a-matching-item)

## 2. Use it in the next request

Open **Get product by ID**. Replace the final `1` in its URL with `{{productId}}`. Type `{{` to see suggestions and press Enter to accept one.

```http
GET {{baseUrl}}/products/{{productId}}
```

Under **Scripts → Post-response**, add this price check.

```js
pm.test("The product costs less than $100", () => {
  pm.expect(pm.response.json().price).to.be.below(100)
})
```

Click **Send**, then **Save**. You should see the keyboard and one passing test. The capture rule handles the lookup. The script checks the price returned by the detail endpoint.

**Prefer a starting point?** Open [**Add snippet**](guide.md#script-snippets). Search for `text/csv` under **Pre-request** to build a CSV payload or `429` under **Post-response** to [retry a rate-limited request](guide.md#retries-and-polling). Press Enter to insert the code and edit it in place.

## 3. Run both requests twice

Select **Runner** on the left rail and click **+** in the tab bar. Choose **Storefront API → Products** and leave only the two GET requests checked, with **Get all products** first. Select **Development** and set **Iterations** to `2`.

To follow the screenshot, click **Save configuration**, name it `Product lookup`, and enable **Record history** and **Download HTML report after run**. Both options are off by default. For a one-off check, skip this step.

Click **Run Products**.

![Collection Runner shows four requests over two iterations and six passing tests. The selected request resolves to /products/2 and returns the keyboard.](images/run.png)

The list request ships with two tests. Add your price check and you get **six passing tests across four requests**. Select a result to see the resolved URL, headers, body and tests for that iteration.

**Want a different product each time?** Click **Configure run**, select only **Get product by ID** and load a [CSV or JSON data file](guide.md#runner-data-files) with a `productId` column or field. Each row supplies one iteration. Use **Save as new configuration** to keep the original setup and its history.

## 4. Take it to the terminal

Leave the demo server running. In a second terminal, run the same two saved requests with Newman.

```sh
npm run newman -- "Storefront API" -e Development \
  --folder "Get all products" --folder "Get product by ID" -n 2
```

Postie converts the capture rule into a post-response script for Newman. The CLI reads saved files, so save edits before switching to the terminal. [CI, reporters, and standalone exports →](guide.md#run-saved-collections-with-newman)

## Run history and reports

### Did the endpoint get slower?

Save a [runner configuration](guide.md#saved-configurations), enable **Record history** and run it a few times. In [**Run history**](guide.md#run-history), select **Avg. response**, **P95 response**, **Failure rate** or **Run duration**. Filter by request to isolate one endpoint, or narrow the chart to the last 10 or 25 runs.

![A simulated product lookup history. Red dots flag failures, diamonds mark collection changes, and a dashed line shows the median.](images/run-history.png)

In this simulated example, requests in run **#8** averaged **143 ms**. The median across runs was **88 ms**. Select the spike to see the matching row. Click **Changed** on run **#10** to inspect a collection change, or use [**Compare runs**](guide.md#compare-runs) to compare any two snapshots.

### How did HTTP 200 fail a test?

Enable [**Download HTML report after run**](guide.md#html-reports). Open the file offline or click **View report** in Postie. **Needs attention** takes you straight to a failing attempt. **Slowest requests** takes you to the longest wait for each listed request.

![A simulated checkout comparison. Both attempts returned HTTP 200, but the shipping fee changed from 8 to 12.](images/response-comparison.png)

Here, **Compare responses** catches a shipping fee that jumped from **$8 to $12**. Both responses said `200 OK`. The pricing test had other opinions.

History keeps up to 100 recordings per configuration on your machine. The [offline report](images/html-report.png) is a separate file containing the request and response details you chose to retain. Review it for secrets before sharing.
