import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupOffers,offerCampaign,changeOfferSelection} from './helpers/offer-fixture.mjs';

for (const scenario of ['removed','revised','offline','unchanged']) {
  test('rechecks campaign before writing a composite cart: '+scenario,async()=>{
    const campaign=offerCampaign();
    let reads=0,writes=0;
    const fetcher=async (url,init)=>{
      if(url==='/cart/add'){writes++;return Response.json(JSON.parse(init.body));}
      if(url.includes('ajax-cart'))return Response.json({items:[]});
      if(++reads>1){
        if(scenario==='removed')return new Response('',{status:404});
        if(scenario==='offline')throw new Error('offline');
        if(scenario==='revised')campaign.revision=4;
      }
      return Response.json({version:2,clientFeatures:'gift-bundles-v1',campaign});
    };
    const h=setupOffers({campaign,fetcher});
    await h.theme.mountBlock(h.block);
    const button=h.block.querySelector('.qb-add');
    button.click();button.click();
    await new Promise(r=>setTimeout(r,60));
    assert.ok(reads>=2);
    assert.equal(writes,scenario==='unchanged'?1:0);
    if(scenario==='removed')assert.ok(h.block.hasAttribute('hidden'));
    if(scenario==='offline')assert.equal(button.disabled,false);
  });
}

test('an expiry during the cart snapshot blocks the pending write',async()=>{
  const campaign=offerCampaign();
  let active=true, writes=0;
  const fetcher=async url=>{
    if(url==='/cart/add'){writes++;return Response.json({items:[]});}
    if(url.includes('ajax-cart')){active=false;return Response.json({items:[]});}
    return active ? Response.json({version:2,clientFeatures:'gift-bundles-v1',campaign}) : new Response('',{status:404});
  };
  const h=setupOffers({campaign,fetcher});
  await h.theme.mountBlock(h.block);
  h.block.querySelector('.qb-add').click();
  await new Promise(r=>setTimeout(r,60));
  assert.equal(writes,0);
  assert.ok(h.block.hasAttribute('hidden'));
});

test('rechecks a main-only campaign and never displays a negative zero',async()=>{
  const campaign=offerCampaign();
  campaign.gifts.enabled=false;
  campaign.bundles.enabled=false;
  let reads=0,writes=0;
  const fetcher=async url=>{
    if(url==='/cart/add'){writes++;return Response.json({items:[]});}
    if(url.includes('ajax-cart'))return Response.json({items:[]});
    return ++reads===1 ? Response.json({campaign}) : new Response('',{status:404});
  };
  const h=setupOffers({campaign,fetcher});
  await h.theme.mountBlock(h.block);
  assert.doesNotMatch(h.block.textContent,/-\$0\.00/);
  h.block.querySelector('.qb-add').click();
  await new Promise(r=>setTimeout(r,60));
  assert.equal(writes,0);
  assert.ok(h.block.hasAttribute('hidden'));
});

test('replacement requires confirmation and retains its own expiry timer',async()=>{
  const campaign=offerCampaign();
  let writes=0, reads=0;
  const fetcher=async url=>{
    if(url==='/cart/add'){writes++;return Response.json({items:[]});}
    if(url.includes('ajax-cart'))return Response.json({items:[]});
    if(++reads>2) return new Response(null,{status:404});
    if(reads===2){
      campaign.revision++;
      campaign.endsAt=new Date(Date.now()+150).toISOString();
    }
    return Response.json({version:2,clientFeatures:'gift-bundles-v1',campaign});
  };
  const h=setupOffers({campaign,fetcher});
  await h.theme.mountBlock(h.block);
  h.block.querySelector('.qb-add').click();
  await new Promise(r=>setImmediate(r));
  assert.equal(writes,0);
  assert.equal(h.block.querySelector('.qb-add').disabled,false);
  await new Promise(r=>setTimeout(r,230));
  assert.ok(h.block.hasAttribute('hidden'));
});

test('bundle receipt follows the shopper language without merchant overrides',async()=>{
  const h=setupOffers();
  h.block.dataset.locale='ja';
  h.block.querySelectorAll('[data-locale]').forEach(node=>node.dataset.locale='ja');
  await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  assert.match(h.block.querySelector('.qb-offer-receipt[data-offer-role=bundle]').textContent,/セット商品/);
});

const tick = () => new Promise(resolve => setImmediate(resolve));
test('cart lock covers tiers and offers, changing tiers after success clears feedback',async()=>{
  const campaign=offerCampaign();
  let release;
  const gate=new Promise(r=>{release=r});
  const h=setupOffers({campaign,fetcher:async(url,init)=>{
    if(url.includes('ajax-cart')){await gate;return Response.json({items:[]});}
    if(url==='/cart/add')return Response.json(JSON.parse(init.body));
    return Response.json({version:2,clientFeatures:'gift-bundles-v1',campaign});
  }});
  await h.theme.mountBlock(h.block);
  h.block.querySelector('.qb-add').click();
  const locked=['.qb-tiers','.qb-offers'].every(sel=>h.block.querySelector(sel).hasAttribute('inert'));
  release();await tick();
  assert.ok(locked);
  assert.match(h.block.querySelector('.qb-status').textContent,/added/);
  h.block.querySelector('.qb-tier-header').click();
  assert.equal(h.block.querySelector('.qb-status').textContent,'');
});

test('return after missing campaign or temporary failure rechecks and recovers',async()=>{
  const campaign=offerCampaign();
  let status=404;
  const h=setupOffers({campaign,fetcher:async()=>status===200?Response.json({campaign}):new Response(null,{status})});
  await h.theme.mountBlock(h.block);
  for (status of [200,503,200,404,200]){
    h.document.dispatchEvent(new h.window.Event('visibilitychange'));await tick();
    assert.equal(Boolean(h.block.querySelector('.qb-add')),status!==404);
    if(status===200)assert.equal(h.block.querySelector('.qb-status').textContent,'');
  }
});

test('copy changes and reordered properties preserve selected accessories and submit once',async()=>{
  const campaign=offerCampaign();let posted=[];
  const h=setupOffers({campaign,fetcher:async(url,init)=>{
    if(url.includes('ajax-cart'))return Response.json({items:[]});
    if(url==='/cart/add'){posted.push(JSON.parse(init.body));return Response.json(posted[0]);}
    return Response.json({version:2,clientFeatures:'gift-bundles-v1',campaign});
  }});
  await h.theme.mountBlock(h.block);
  changeOfferSelection(h,'c');
  campaign.copy={'widget.title':'New title'};
  delete campaign.id;campaign.id='offers';
  h.block.querySelector('.qb-add').click();await tick();
  assert.equal(posted.length,1);
  assert.ok(posted[0].items.some(item=>item.id==='v-c'));
  assert.equal(h.block.querySelector('.qb-heading').textContent,'New title');
});

test('replacement campaign with manual selection drops previous automatic defaults', async () => {
  const campaign = offerCampaign();
  campaign.widget = { variants: { defaultSelection: 'first_available' } };
  const h = setupOffers({campaign, fetcher:async () => Response.json({version:2,clientFeatures:'gift-bundles-v1',campaign})});
  await h.theme.mountBlock(h.block);
  assert.ok(h.block.querySelector('[data-product-row]'));
  campaign.id = 'new-offer';
  campaign.widget.variants.defaultSelection = 'none';
  h.document.dispatchEvent(new h.window.Event('visibilitychange'));
  await tick();
  assert.equal(h.block.querySelector('[data-product-row]'), null);
  assert.equal(h.block.querySelector('.qb-add').disabled,true);
});

for (const transition of ['expired', 'scheduled', 'higher priority']) {
  test('refreshes a visible product once at the next boundary: '+transition, async () => {
    const campaign=offerCampaign();
    campaign.gifts.enabled=campaign.bundles.enabled=false;
    let reads=0;
    const h=setupOffers({campaign,fetcher:async()=>{
      if (++reads>1) return Response.json({campaign:{...campaign,id:'next',copy:{'widget.title':'Next promotion'}}});
      const nextChangeAt=new Date(Date.now()+120).toISOString();
      if (transition==='scheduled') return Response.json({nextChangeAt},{status:404});
      return transition==='expired' ? Response.json({campaign:{...campaign,endsAt:nextChangeAt}}) : Response.json({campaign,nextChangeAt});
    }});
    await h.theme.mountBlock(h.block);
    await new Promise(resolve=>setTimeout(resolve,260));
    assert.equal(reads,2);
    assert.equal(h.block.querySelector('.qb-heading')?.textContent,'Next promotion');
  });
}
