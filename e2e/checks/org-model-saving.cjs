// The save response is mocked; this checks the page's save path without changing models.
const assert=require('node:assert/strict');
module.exports=async({page,go,shot})=>{
 let submitted;
 await page.route('**/api/control-plane/resources/model-aliases/commands/replace',async route=>{
  submitted=route.request().postDataJSON();
  await route.fulfill({json:{resource:{kind:'model-aliases',version:submitted.expected_version+1,value:submitted.value}}});
 });
 await go('/access/models');
 await page.getByLabel('New alias',{exact:true}).fill('e2e-test');
 await page.getByRole('button',{name:'Add alias',exact:true}).click();
 await page.getByLabel('e2e-test',{exact:true}).fill('test/model');
 await page.getByRole('button',{name:'Review and save',exact:true}).click();
 await page.getByRole('button',{name:'Save',exact:true}).click();
 await page.getByRole('heading',{name:/^Review \d/}).waitFor({state:'hidden'});
 assert.equal(submitted?.value['e2e-test'],'test/model');
 await shot('saved');
};
