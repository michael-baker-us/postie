export async function choose(trigger, name) {
  await trigger.click()
  await trigger.page().getByRole('listbox').getByRole('option', { name, exact: true }).click()
}
