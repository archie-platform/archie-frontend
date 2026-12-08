const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = new URL(process.argv[2]).origin;
const source = {id:'11111111-1111-4111-8111-111111111111',label:'GitHub',connector:'my-github',url:'/hooks/id/11111111-1111-4111-8111-111111111111',verification:'hmac'};
const workflow = {id:'22222222-2222-4222-8222-222222222222',name:'Triage',body:'inputs:\n  repository:\n    type: object\n  issue_body:\n    type: string\n  issue_url:\n    type: string\nsteps: []\n'};
const connector = {name:'my-github',package:'github',capabilities:{events:[{name:'issue.opened'},{name:'issue.closed'}],webhook:{scheme:'hmac-sha256',header:'X-Hub-Signature-256',prefix:'sha256=',encoding:'hex',secret:'webhook.secret'}}};
const issued = {id:source.id,url:source.url,secret:'synthetic-fixture'};
const requests = [];
const triggers = [];
(async () => {
 const browser = await chromium.launch({headless:true});
 const page = await browser.newPage({viewport:{width:390,height:844}}); page.setDefaultTimeout(5000);
 await page.route('**/*', async r => {
   const req=r.request(), u=new URL(req.url());
   if (u.origin !== base) return r.abort();
   if (!u.pathname.startsWith('/api/')) return r.continue();
   if (req.method() !== 'GET') {
     const body=req.postDataJSON(); requests.push([u.pathname,body]);
     if(u.pathname==='/api/sources') return r.fulfill({json:issued});
     if(u.pathname==='/api/triggers/preview') return r.fulfill({json:{evaluated:1,matched:1,events:[{event_id:'event-1',inputs:{repository:{owner:'acme',issue_number:7}},run_input:{repository:{owner:'acme',issue_number:7}}}]}});
     if(u.pathname==='/api/triggers') {
       const trigger={id:'33333333-3333-4333-8333-333333333333',...body,workflow:'Triage',source:'GitHub',enabled:true,status:'armed'};
       triggers.push(trigger);
       return r.fulfill({json:trigger});
     }
     return r.fulfill({json:{}});
   }
   const data={ '/api/auth/status':{setup_required:false,user:{id:'u',display_name:'Operator',kind:'operator'},instance:'archie'}, '/api/authentication':{public_url:base}, '/api/capabilities':{sections:{events:true,chat:false}}, '/api/orgs':{orgs:[{id:'test',name:'Test',role:'owner',version:1}],current:'test',instance_admin:true}, '/api/alerts':{alerts:[]}, '/api/connectors':[connector], '/api/sources':[source], '/api/workflows':[workflow], '/api/triggers':triggers };
   return r.fulfill({json:data[u.pathname] ?? {}});
 });
 try {
 await page.goto(base+'/events/sources');
 await page.getByRole('button',{name:'New source',exact:true}).first().click();
 let d=page.getByRole('dialog'); await d.locator('#source-name').fill('New source');
 await d.getByRole('combobox',{name:'Connector'}).click(); await page.getByRole('option',{name:'my-github'}).click();
 assert.equal(await d.getByLabel('Signature header').inputValue(), 'X-Hub-Signature-256');
 assert.equal(await d.getByLabel('Signature prefix').inputValue(), 'sha256=');
 assert.equal(await d.getByLabel('Signature header').getAttribute('readonly'), '');
 await d.getByRole('button',{name:'Add source',exact:true}).click();
 await page.getByText('Payload URL',{exact:true}).waitFor(); await page.getByText('application/json',{exact:true}).waitFor();
 assert.deepEqual(requests[0],['/api/sources',{label:'New source',connector:'my-github'}]);
 await page.getByRole('button',{name:'Done',exact:true}).click();
 await page.goto(base+'/events/triggers');
 await page.getByRole('button',{name:'New trigger',exact:true}).first().click(); d=page.getByRole('dialog');
 await d.getByLabel('Name',{exact:true}).fill('triage'); await d.getByLabel('Owner').fill('operator'); await d.getByLabel('Purpose').fill('Triage issues');
 await d.getByRole('combobox',{name:'Source'}).click(); await page.getByRole('option',{name:'GitHub'}).click();
 await d.getByRole('combobox',{name:'Event type'}).click(); await page.getByRole('option',{name:'issue.opened'}).click();
 await d.getByRole('combobox',{name:'Workflow'}).click(); await page.getByRole('option',{name:'Triage'}).click();
 await d.getByText('Workflow inputs: repository, issue_body, issue_url').waitFor();
 await d.getByLabel('Workflow input expressions').fill("repository={'owner': event.fields.owner, 'issue_number': event.fields.number}\nissue_body=event.fields.body\nissue_url=event.fields.url");
 await d.getByRole('button',{name:'Preview'}).click(); await d.getByText('1 matched of 1 events').waitFor(); await d.getByText('"issue_number": 7',{exact:false}).first().waitFor();
 await d.getByRole('button',{name:'Publish'}).click(); await d.waitFor({state:'hidden'});
 const preview=requests.find(([path])=>path==='/api/triggers/preview')[1]; const saved=requests.find(([path])=>path==='/api/triggers')[1];
 assert.equal(saved.pending,undefined); assert.equal(saved.declared_event_type,'issue.opened'); assert.deepEqual(saved.inputs,preview.inputs); assert.match(saved.inputs.repository,/event.fields.number/);
 await page.getByText('Editing and resume unavailable until draft protection is fixed',{exact:true}).waitFor();
 console.log('PASS: source defaults, GitHub setup, event selector, object input, preview and publish at phone width (mock API)');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
