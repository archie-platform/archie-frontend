// A pending workflow proposal's Change section renders the workflow source as
// a script, not as one escaped JSON string.
module.exports = async ({ page, go, shot, fail, settled, skip }) => {
  await go('/');
  const base = new URL(page.url()).origin;
  const proposals = await (await page.request.get(`${base}/api/proposals`)).json();
  const proposal = proposals.find((p) => p.kind === 'workflow_change') || proposals[0];
  if (!proposal) skip('no proposal to read');

  await go(`/proposals/${proposal.id}`);
  const heading = page.getByRole('heading', { name: 'Change' });
  if (!(await heading.count())) skip('this proposal has no change section');
  await settled('text=Change');
  await shot('proposal');

  const change = await page.evaluate(() => {
    const sections = [...document.querySelectorAll('section, [data-section]')];
    const target = sections.find((s) => s.querySelector('h2,h3')?.textContent?.trim() === 'Change');
    const scope = target || document.body;
    const code = [...scope.querySelectorAll('pre, code')].map((el) => el.textContent || '').join('\n');
    return code;
  });
  if (!change.includes('workflow({')) fail('the Change section does not render the workflow source');
  if (/\\n/.test(change)) fail('the Change section shows escaped newlines');
};
