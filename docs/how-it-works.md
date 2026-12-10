# How I built this

I made this collection for Parity’s tenth anniversary: a glass Parity logo in twelve colour and rarity tiers, issued as NFTs on Polkadot Hub. Minting has closed. You can still browse the collection, see its owners and open each piece in the animated viewer.

I built a claim flow with email verification for the drop, then replaced it with a static gallery and viewer. This is how I made the artwork, issued the NFTs on Polkadot Hub and kept them viewable after minting closed.

## What makes up one NFT?

The ownership record and the artwork live in different places. Polkadot Hub records the NFT and its owner. IPFS holds the document that describes the piece and the files that display it.

<figure class="article-diagram" aria-labelledby="nft-parts-caption">
  <figcaption id="nft-parts-caption">Follow the links from an NFT to its artwork</figcaption>
  <ol class="article-flow article-flow-three">
    <li><span class="diagram-label">On Polkadot Hub</span><h3>NFT record</h3><p>Collection ID + item ID<br>Owner’s account<br>Metadata link</p><span class="diagram-connection">Links to the description</span></li>
    <li><span class="diagram-label">On IPFS</span><h3>Metadata JSON</h3><p>Name, hash, tier and rarity<br>Preview image link<br>Animated artwork link</p><span class="diagram-connection">Links to the files</span></li>
    <li><span class="diagram-label">On IPFS</span><h3>Artwork</h3><p>A still preview and an HTML viewer with the code and assets needed to draw the glass logo.</p></li>
  </ol>
</figure>

The collection uses Polkadot’s Nfts pallet, which supplies collection management, minting and ownership directly on the chain. The metadata link connects that record to the artwork. For this collection, the hash, tier and rarity are in the IPFS metadata.

## 1. Make artwork that can be reproduced

I used Three.js to render the glass logo. Each NFT has a recorded hash: a string of hexadecimal characters that the renderer turns into a numeric seed. Starting with the same seed makes the program choose the same tier each time the piece opens.

<div class="article-seed" role="group" aria-label="How the artwork hash determines the tier">
  <div><strong>Recorded hash</strong><span>The piece’s input</span></div><span aria-hidden="true">→</span><div><strong>Numeric seed</strong><span>Starts the same sequence</span></div><span aria-hidden="true">→</span><div><strong>Tier</strong><span>Chooses glass and glow colours</span></div>
</div>

The tier weights, hash-to-seed conversion and order of the program’s choices all affect the result. Keep those consistent when moving the artwork to another viewer.

<details class="article-detail"><summary>How I generated the hash</summary><p>The minting code calculated a SHA-256 hash from the lowercased email address, collection ID and item ID, separated by colons. Hashing an email does not make it anonymous. The viewer uses the hash saved in the NFT’s metadata and does not need the email address.</p></details>

To launch a collection, publish the renderer and its assets first, then the preview images. I uploaded images and metadata through Pinata. Each metadata document describes the NFT and points to the preview image and animated artwork. The artwork link includes the item’s hash so that the viewer knows which piece to draw.

<details class="article-detail"><summary>What goes in the metadata?</summary><dl class="article-fields"><div><dt><code>name</code> and <code>description</code></dt><dd>The title and description shown by a viewer.</dd></div><div><dt><code>image</code></dt><dd>An IPFS link to the still preview.</dd></div><div><dt><code>animation_url</code></dt><dd>An IPFS link to the HTML viewer, with the artwork hash in its query string.</dd></div><div><dt><code>attributes</code></dt><dd>The item ID, hash, tier and rarity.</dd></div></dl></details>

Open the published links before recording them on-chain. Keep copies of the files and maintain their IPFS pins. A content identifier lets a reader verify the bytes they receive; availability depends on someone continuing to serve them.

## 2. Create the collection and test a mint

Create a collection on Polkadot Hub, then mint individual items into it. Each item gets an ID within the collection, an owner and a metadata link.

<ol class="article-steps">
  <li><h3>Choose the permissions</h3><p>Decide who can mint, update metadata and lock or unlock transfers. Create the collection, save its ID and configure its roles, minting rules and any supply limit. Fund the accounts for fees and storage deposits.</p></li>
  <li><h3>Rehearse with test accounts</h3><p>Use a suitable testnet or a local fork of the target chain. Check the permissions, deposits, recipient addresses and failure cases with test content before the production drop.</p></li>
  <li><h3>Mint and attach the metadata</h3><p>Create the item for the recipient and set its metadata link. The minting code also included a transfer lock for this soulbound collection.</p></li>
  <li><h3>Read back the result</h3><p>Wait for finalization, check the transaction results and read the item from the chain. Verify its owner, metadata link and transfer settings, then open the metadata and artwork.</p></li>
</ol>

I used a proxy account so that the service could act on behalf of the collection owner. The proxy’s allowed calls and the represented account’s collection permissions both had to permit the operation. The [Polkadot NFT pallet documentation](https://developers.polkadot.com/wiki/learn/learn-nft-pallets/) explains the collection roles.

<details class="article-detail"><summary>The PAPI calls behind the mint</summary><p>The code used PAPI, the TypeScript Polkadot API. Collection creation uses <code>Nfts.create</code>. The minting code built <code>Nfts.force_mint</code>, <code>Nfts.set_metadata</code> and <code>Nfts.lock_item_transfer</code> in <code>Utility.batch_all</code>, wrapped in an <code>AssetManager</code> <code>Proxy.proxy</code> call.</p><p>Generate PAPI’s types from your target chain before adapting the calls. After submission, inspect the proxy results as well as the outer transaction. If submission times out, check the chain before retrying; the item may already exist.</p></details>

A transfer lock prevents the owner from transferring an item while the lock applies. Whether it can be unlocked, its metadata changed or the item burned depends on the collection’s settings and the permissions its administrators retain.

## 3. Let eligible people claim a piece

The drop used an email allowlist. The application checked eligibility, verified the email address and accepted the account that would receive the NFT.

<figure class="article-diagram" aria-labelledby="claim-flow-caption">
  <figcaption id="claim-flow-caption">The claim flow during the drop</figcaption>
  <ol class="article-flow article-flow-four">
    <li><span class="diagram-label">1 · Eligibility</span><h3>Check the email</h3><p>Check that the email address is on the allowlist and has not already been used to claim an NFT.</p></li>
    <li><span class="diagram-label">2 · Verification</span><h3>Enter the code</h3><p>The person receives an email code and enters it in the application.</p></li>
    <li><span class="diagram-label">3 · Recipient</span><h3>Choose an account</h3><p>Provide the address that will own the NFT.</p></li>
    <li><span class="diagram-label">4 · Mint</span><h3>Issue the item</h3><p>The service publishes metadata and submits the mint to Polkadot Hub.</p></li>
  </ol>
</figure>

I built the minting application in October 2025, when the Polkadot application platform was not ready to host the full application. Vercel hosted the frontend and backend, including email authentication, while Polkadot Hub handled NFT issuance and ownership. I chose that stack to ship quickly. Bulletin was not available for this application at the time, so I used IPFS pinning through Pinata. Using Polkadot Hub and its tooling was also an educational exercise: I wanted to establish practices that others could reuse.

<dl class="article-stack"><div><dt>Next.js</dt><dd>The React interface and server routes.</dd></div><div><dt>Turso / SQLite</dt><dd>The allowlist, verification codes and minting state; SQLite was used locally.</dd></div><div><dt>Nodemailer + ProtonMail SMTP</dt><dd>Verification and confirmation emails.</dd></div><div><dt>Pinata</dt><dd>IPFS uploads for images and metadata.</dd></div><div><dt>PAPI</dt><dd>Building and submitting chain transactions.</dd></div><div><dt>Three.js</dt><dd>Drawing the animated artwork.</dd></div></dl>

The database tracked claims against the email allowlist. Polkadot Hub recorded NFT ownership. To retire a minting service, first export the item IDs, owners, metadata links, artwork hashes and finalized block references, then compare those records with the database.

## 4. Keep the collection viewable

After the drop closed, the view-only Paseo site replaced the minting application. It serves HTML, JavaScript and assets, with collection and identity records exported at finalized blocks. Viewing a piece no longer needs email verification, a database or a transaction signer.

The gallery loads WebP previews generated from the original PNGs. Opening a piece runs the original HTML and JavaScript renderer with the NFT’s hash.

The original metadata and artwork are also stored on Bulletin under the same IPFS content identifiers. The site’s artwork and metadata links open those files through Bulletin’s IPFS gateway. Moving the hosting does not require changing the NFTs or their recorded links.

<figure class="article-diagram" aria-labelledby="viewer-flow-caption">
  <figcaption id="viewer-flow-caption">What the viewer reads</figcaption>
  <div class="article-viewer-flow">
    <div class="diagram-sources"><div><span class="diagram-label">Polkadot Hub + IPFS metadata</span><h3>Collection records</h3><p>Item IDs, owners and artwork hashes.</p></div><div><span class="diagram-label">Polkadot People</span><h3>Public identities</h3><p>Display names associated with owner accounts.</p></div></div>
    <div class="diagram-destination"><span class="diagram-label">Saved records → browser</span><h3>Gallery and viewer</h3><p>The gallery pairs each NFT with its owner. Opening a piece passes its recorded hash to the renderer.</p><p>Names help identify accounts; the account address remains visible.</p></div>
  </div>
</figure>

Build the catalogue by reading the collection’s items and owners, then resolving their metadata links. This collection’s metadata supplies the hash, tier and rarity. If an item’s hash is missing, report the missing data rather than assigning a new hash and displaying a different piece.

For owner names, query the Identity pallet on Polkadot People. Show the display name, or parent and subidentity name, alongside the account address. Some accounts have no public name. A failed lookup should retain any saved name rather than erase it.

<p>When Polkadot hosting through <code>.dot.li</code> is usable, I plan to move the viewer there and read live ownership and identities through the host’s chain client, while keeping the site view-only.</p>

<details class="article-detail"><summary>Chain reads and unavailable data</summary><p>Read <code>Nfts.Item</code> for item IDs and owners, and the corresponding item metadata for IPFS links. An IPFS gateway provides HTTP access to the JSON. Keep a failed read separate from an empty result: an unavailable chain connection does not mean the collection is empty.</p><p>A hash on its own can open an artwork preview. It does not prove that an NFT was minted or establish who owns it; those answers come from the collection records.</p></details>

<h2>How I’d build it today</h2>
<p>For a new drop, I’d aim to host the site, artwork and metadata on Bulletin, with renewals in place to keep them available. The application would use the host’s TrUAPI for chain access rather than manage its own RPC connections.</p>
<p>I’d move eligibility checks and duplicate-claim protection into a smart contract. ZK Email could provide a way to prove eligibility through an email domain without revealing the full address. For a private allowlist, the design would need a proof of membership; encrypting the list alone would not prove that someone belongs to it. The contract would verify the proof and record a claim identifier that prevents the same entitlement being used twice.</p>
<p>Statement Store could carry optional, short-lived notifications. The contract would hold the durable claim record. This is a proposed design for a new drop. The existing collection remains view-only.</p>
