# Public IPFS retrieval check, 9 December 2026

Bulletin served all 175 original blocks directly to an isolated IPFS client, with every SHA-256 digest verified and Pinata excluded. Public provider discovery still returned only Pinata for all 48 roots. The remaining problem is provider advertising.

## Public discovery

Queried `https://delegated-ipfs.dev/routing/v1/providers/<CID>` for all 48 original roots, accepting NDJSON. All 48 requests returned HTTP 200. Every returned provider had Pinata addresses; none identified Bulletin. This covers the 38 metadata documents, nine image roots and shared renderer directory. It is one public routing service's observation, not proof that every routing index has the same view.

A fresh Kubo 0.43.2 node using the public DHT returned no providers within the renderer's 45-second lookup or a metadata root's 20-second lookup. These timeouts are inconclusive on their own.

## Retrieval with Pinata excluded

A separate, initially empty Kubo repository had no imported CARs, no bootstrap peers, routing disabled, mDNS and relays disabled, and address filters allowing only the resolved Bulletin bootnode addresses. It connected explicitly to the four peer IDs in the pinned Bulletin light chain spec. Its connected-peer list contained only those four Bulletin peers. No Pinata or public gateway requests were used by this node. Both test nodes had provider announcements disabled so that they would not advertise the collection themselves.

All four peer connections succeeded. Initial requests failed because Kubo 0.43.2's Bitswap broadcast control suppressed requests to these connected peers. Setting `Internal.Bitswap.BroadcastControl.Enable=false` and restarting the isolated node resolved this. All 175 original blocks then downloaded and matched the SHA-256 digests in their CIDs. No CAR was imported into this repository. The first metadata request after the correction populated one block; the subsequent full verification included that block and fetched the other 174.

[Verified block results](ipfs-check-2026-12-09/bulletin-retrieval.json), [connected peers](ipfs-check-2026-12-09/bulletin-peers-after.txt) and [public provider responses](ipfs-check-2026-12-09/providers.json) preserve the observations. The earlier failed attempt is retained separately. A separate Bulletin RPC control also returned three original blocks with matching digests.

## Why advertising fails

The inspected live peer reports deployed SDK revision `ab6dc25243abd566abec27f3024e80b104759edc` and advertises Bitswap plus chain-specific Kademlia, but not the public IPFS DHT protocol `/ipfs/kad/1.0.0`.

At that revision, [the node starts the IPFS DHT publisher only when IPFS bootnodes are configured](https://github.com/paritytech/polkadot-sdk/blob/ab6dc25243abd566abec27f3024e80b104759edc/substrate/client/network/src/litep2p/mod.rs#L542-L555). The observed protocol list is consistent with this publisher being disabled. Node operators need to configure public IPFS bootnodes alongside IPFS serving and confirm that the public protocol starts.

There is also a hash-type bug for this collection: [the publisher converts indexed hashes to Blake2b multihashes](https://github.com/paritytech/polkadot-sdk/blob/ab6dc25243abd566abec27f3024e80b104759edc/substrate/client/network/src/ipfs_block_provider.rs#L242-L245). The original NFT blocks use SHA-256. Public routing keys include the hash algorithm, so advertising the same digest as Blake2b does not advertise the original SHA-256 CID. The provider needs to preserve each indexed block's hash algorithm when creating, renewing and removing provider records, and backfill records for retained content.

## What is needed before cancelling Pinata

The original CIDs must be advertised through public IPFS routing and served to an ordinary client that has neither cached data nor a Pinata connection. That can be provided by Bulletin infrastructure with working public IPFS discovery and serving, or by an independent IPFS node that imports and pins the recovery CAR and regularly announces its providers. Neither option requires changing NFT metadata or CIDs.

The GitHub recovery archive preserves the bytes, but GitHub is not an IPFS provider. The current GitHub and Bulletin backups therefore do not by themselves prove continuous resolution through existing public gateways.
