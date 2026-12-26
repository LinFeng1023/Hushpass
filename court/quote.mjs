import { pathToFileURL } from "node:url"
import { AbiCoder, Contract, JsonRpcProvider, formatEther, getAddress } from 'ethers'

// https://github.com/kleros/kleros-v2/tree/master/contracts/deployments
// Only read operations are used against these public endpoints.
const networks = {
  sepolia: {
    name: 'Arbitrum Sepolia', chainId: 421614, courtId: 1,
    url: 'https://sepolia-rollup.arbitrum.io/rpc',
    core: '0xE8442307d36e9bf6aB27F1A009F95CE8E11C3479',
    resolver: '0xed31bEE8b1F7cE89E93033C0d3B2ccF4cEb27652',
    evidence: '0xA88A9a25cE7f1d8b3941dA3b322Ba91D009E1397',
    implementation: '0xC4e64e6E949936a18269937FC1e18cb11E3db14D',
  },
  one: {
    name: 'Arbitrum One', chainId: 42161, courtId: 34,
    url: 'https://arb1.arbitrum.io/rpc',
    core: '0x991d2df165670b9cac3B022f4B68D65b664222ea',
    resolver: '0xb5526D022962A1fFf6eD32C93e8b714c901F4323',
    evidence: '0x48e052B4A6dC4F30e90930F1CeaAFd83b3981EB3',
    implementation: '0xA502A3942abCF8e71FBD87ed442B39b798b192C8',
  },
}

export async function quote(network) {
  const cfg = networks[network]
  const provider = new JsonRpcProvider(cfg.url, cfg.chainId, { batchMaxCount: 1, staticNetwork: true })
  try {
    const chain = await provider.send('eth_chainId', [])
    if (Number(chain) !== cfg.chainId) throw new Error('Unexpected chain')
    // Allow the public RPC load balancer's replicas time to reach this block.
    const block = await provider.getBlockNumber() - 100
    const at = { blockTag: block }
    const core = new Contract(cfg.core, [
      'function courts(uint256) view returns(uint96,bool,uint256,uint256,uint256 feeForJuror,uint256,bool disabled)',
      'function isSupported(uint96,uint256) view returns(bool)',
      'function arbitrationCost(bytes) view returns(uint256)',
    ], provider)
    const resolver = new Contract(cfg.resolver, [
      'function templateRegistry() view returns(address)',
      'function arbitrator() view returns(address)',
    ], provider)
    const extraData = AbiCoder.defaultAbiCoder().encode(['uint256', 'uint256', 'uint256'], [cfg.courtId, 3, 1])
    const slot = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'
    const [registry, arbitrator, court, supported, fee, implementation] = await Promise.all([
      resolver.templateRegistry(at), resolver.arbitrator(at), core.courts(cfg.courtId, at),
      core.isSupported(cfg.courtId, 1, at), core.arbitrationCost(extraData, at),
      provider.getStorage(cfg.evidence, slot, block),
    ])
    if (arbitrator !== cfg.core || court.disabled || !supported || fee !== 3n * court.feeForJuror) {
      throw new Error('Recheck Kleros V2 deployment, court and Classic kit support')
    }
    if (getAddress('0x' + implementation.slice(-40)) !== cfg.implementation) {
      throw new Error('EvidenceModule changed. Verify the evidence grouping before continuing.')
    }
    return { ...cfg, registry, block, jurors: 3, kit: 1, feeEth: formatEther(fee) }
  } finally {
    provider.destroy()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ['sepolia', 'one']) {
    const cfg = await quote(name)
    console.log(JSON.stringify(cfg, null, 2))
  }
}
