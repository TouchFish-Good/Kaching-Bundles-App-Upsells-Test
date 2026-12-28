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
    if(++reads>1){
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
