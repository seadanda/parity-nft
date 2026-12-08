# How I built this

I built this collection for Parity's tenth anniversary: a glass Parity logo with twelve possible tiers, issued as NFTs on Polkadot Hub. The drop is now closed. This site lets you browse the collection and view the artwork, and this article explains how to launch a collection of your own before building a viewer for it.

The original application called the chain Polkadot Asset Hub, so that name still appears in RPC addresses and older code. The collection uses the native Nfts pallet. I didn't deploy an NFT smart contract.

## Start with the collection

An NFT here has a collection ID and an item ID. The chain records its owner, configuration, attributes and metadata pointer. The artwork and JSON metadata live off-chain on IPFS. Keeping those two parts separate makes the rest of the process easier to understand: minting creates the item on the chain; publishing the artwork gives a viewer something to display.

For a new collection, first decide who can issue items, change metadata and lock or unlock transfers. Create the collection through Nfts.create with the intended administrator and collection configuration, then record the collection ID from the finalized result. Set the collection team and mint settings deliberately, including any supply limit. Fund the accounts for transaction fees and storage deposits using the values reported by the target runtime. The [Polkadot NFT pallet documentation](https://developers.polkadot.com/wiki/learn/learn-nft-pallets/) describes the owner, admin, issuer and freezer roles.

For this drop, the minting service used a proxy account to act on behalf of the collection owner. The implementation built AssetManager proxy calls for minting, metadata and transfer locking, and AssetOwner proxy calls for item attributes. A proxy relationship alone is not enough: the represented account must also have the required collection or item permissions, and the proxy type must allow the call. Check both against the runtime you will use. Keep signing credentials on the issuing side; a public viewer does not need them.

## Publish the artwork before minting

I used Three.js to render the glass logo. Each item's hash drives the same deterministic tier calculation, so opening an existing item does not draw a new tier. The twelve tier weights and the hash-to-seed conversion are part of the artwork's behaviour. Even an apparently harmless change to the order of random-number calls can change the result.

The original minting code generated a SHA-256 hash from the lowercased email address, collection ID and item ID, separated by colons. That describes this collection's historical process; it is not a recipe for anonymous identity or a claim that the result is unpredictable. For existing items, the viewer reads the recorded hash instead of reconstructing it from a person's email.

I uploaded tier preview images and item metadata through Pinata. Each metadata document contained a name, description, image URL, animation_url and attributes for the item ID, hash, tier and rarity. The animation_url pointed to an IPFS-hosted HTML viewer with the hash in its query string. The chain's metadata value was the IPFS URI of that JSON document.

For your own collection, publish the renderer and its assets first, then the preview images, then the metadata that links to them. Open those links independently before putting their URIs on-chain. An IPFS content identifier identifies content; it does not guarantee that someone will keep serving it. Retain the source files and maintain pins or another means of making the content available.

## Rehearse the whole mint

Before a production launch, rehearse with a test collection on a testnet that supports the required calls, or with a local fork of the target runtime. Use separate test accounts and test content. Exercise the actual proxy permissions, deposits, recipient addresses and failure cases, rather than testing only whether the artwork renders.

The production minting code used PAPI, the TypeScript Polkadot API, to construct Nfts.force_mint, Nfts.set_metadata and Nfts.lock_item_transfer inside Utility.batch_all, wrapped in Proxy.proxy. It also built a second proxy batch for hash, tier and rarity attributes. Those call names describe the historical implementation; generate types from the target chain and check its current permissions before adapting it.

A transfer lock is the mechanism behind the drop's description as soulbound. It is not, by itself, proof that nobody can ever unlock transfers, change metadata or burn an item. Those possibilities depend on the collection's configuration and retained permissions.

Wait for finalization and inspect every relevant result, including nested ProxyExecuted results. A finalized outer extrinsic does not establish that every proxied operation succeeded. Read the item back from storage and check its owner, metadata URI, attributes and transfer settings. If submission times out, check the chain before retrying: a timeout does not prove that nothing was minted.

Keep an export of collection and item IDs, owners, metadata URIs, artwork hashes and finalized block references. Resolve the metadata and artwork independently. That export helps reconcile the issuing service with the chain and gives you a record to verify before retiring the service.

## The original application

I chose the frontend stack to ship quickly. The minting application used Next.js for its React interface and server routes. Turso, with local SQLite for development, held the allowlist, verification codes and minting state. Nodemailer sent verification and confirmation emails through ProtonMail SMTP. Pinata handled IPFS uploads, PAPI built and submitted chain transactions, and Three.js displayed the artwork.

The backend let me authenticate people by email and ship the drop quickly. I used IPFS pinning because Bulletin did not yet exist. Using Polkadot Hub and the Polkadot tooling was also an educational exercise: I wanted to establish practices that others could reuse.

Those components served the live drop: check eligibility, verify an email address, accept a recipient address, publish metadata and submit a mint. The database also tracked whether an address on the email allowlist had claimed an item. That application state was separate from the NFT ownership recorded on-chain.

## Build a viewer from chain reads

Once the drop closed, viewing an NFT no longer needed an allowlist, email verification, a database or a signer. The viewer is a static build. A public catalogue records the collection at a finalized block. The Vercel edition can refresh ownership directly from the chain; the minimal Paseo build uses the saved catalogue without live ownership refresh. The page distinguishes that saved snapshot from a successful live read and uses the existing artwork to display each item.

For owner names, resolve each account against the Identity pallet on Polkadot People. Read the display name, or the parent and subidentity name, and keep the account address visible. An account may have no public identity; an unavailable RPC read should not remove a name already saved in the catalogue’s identity snapshot.

To build that viewer, start with the collection ID. Read Nfts.Item entries for item IDs and owners, then read the corresponding metadata and attributes. Obtain each item's saved artwork hash from those records or its IPFS metadata. Treat a missing hash as missing data; do not generate a substitute and present it as the minted artwork. Resolve IPFS URIs through a gateway when the browser needs HTTP access.

Separate the collection lookup from rendering. The lookup answers which item exists, who owns it and which content it references. The renderer takes the recorded hash and displays the artwork. A hash-only preview can reproduce an appearance, but it cannot prove that an item was minted or that a particular account owns it.

The hosting service only needs to serve HTML, JavaScript and assets. Chain RPC and IPFS availability still matter, so the page needs loading, empty and error states. A failed read should not look like an empty collection.

## Keep the artwork, replace the application

The application code is not precious. The services that helped run a temporary drop do not need to run for as long as people want to view their NFTs. I can replace the framework and hosting arrangement while preserving the recorded hashes and the renderer that gives those hashes their appearance.

That is the useful boundary for this project: keep the NFT records and artwork reproducible, and let the surrounding application get smaller as its job gets smaller.
