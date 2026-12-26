import { readFileSync } from 'node:fs'
import { createHardhatRuntimeEnvironment } from 'hardhat/hre'
import { BrowserProvider, Contract, ContractFactory, Interface } from 'ethers'
import solc from 'solc'

let artifacts
function compile() {
  if (artifacts) return artifacts
  const sources = Object.fromEntries(['HushpassBond', 'DemoCourt'].map(name => {
    const path = `contracts/${name}.sol`
    return [path, { content: readFileSync(new URL(path, import.meta.url), 'utf8') }]
  }))
  const output = JSON.parse(solc.compile(JSON.stringify({
    language: 'Solidity',
    sources,
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: 'cancun',
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
    },
  }), { import: name => ({ contents: readFileSync(new URL('node_modules/' + name, import.meta.url), 'utf8') }) }))
  const errors = output.errors?.filter(e => e.severity === 'error')
  if (errors?.length) throw new Error(errors.map(e => e.formattedMessage).join('\n'))
  artifacts = output.contracts
  return artifacts
}

async function deploy(signer, name, ...args) {
  const { abi, evm } = compile()[`contracts/${name}.sol`][name]
  const contract = await new ContractFactory(abi, evm.bytecode.object, signer).deploy(...args)
  return contract.waitForDeployment()
}

const registryAbi = [
  'function setDisputeTemplate(string,string,string) returns (uint256)',
  'event DisputeTemplate(uint256 indexed id, string indexed tag, string data, string mappings)',
]
export const eventAbi = new Interface([
  ...registryAbi,
  'event Evidence(uint256 indexed group, address indexed party, string entry)',
  'event DisputeCreation(uint256 indexed disputeId, address indexed arbitrable)',
])

export function eventArgs(receipt, contract, name) {
  const abi = contract.interface ?? eventAbi
  const topic = abi.getEvent(name).topicHash
  const log = receipt.logs.find(x =>
    x.address.toLowerCase() === (contract.target ?? contract).toLowerCase() && x.topics[0] === topic)
  if (!log) throw new Error(`No ${name} event from the expected contract`)
  return abi.parseLog(log).args
}

// Self-contained ballot for local simulation. No invented IPFS URL or external upload.
function template(arbitrator, chainId) {
  return JSON.stringify({
    title: 'Hushpass voucher dispute',
    description: 'An agent accepted a private eligibility receipt. Judge only the two texts in the committed voucher evidence. The policy is the exact promise. The report is the delivered offer. All promised conditions must hold. New mandatory spending, a shorter session or a different location breach the promise. Never request health records. Refusal splits the bond equally, with an odd wei returned to the agent.',
    question: 'Does the delivered voucher meet every term of the promise?',
    answers: [
      { id: '0x01', title: 'Yes', description: 'All conditions are met. Return the bond to the agent.' },
      { id: '0x02', title: 'No', description: 'A condition is unmet. Award the bond to the user.' },
    ],
    version: '1.0', category: 'Other', lang: 'en_US',
    arbitratorAddress: arbitrator, arbitratorChainID: String(chainId),
  })
}

// Hardhat always creates a local EVM, even with a fork source. Never creates a public signer.
export async function sandbox(fork) {
  const network = { type: 'edr-simulated', chainId: 31337 }
  if (fork) network.forking = { url: fork.url, blockNumber: fork.block }
  const hre = await createHardhatRuntimeEnvironment({ networks: { demo: network } }, {}, import.meta.dirname)
  const connection = await hre.network.create('demo')
  const provider = new BrowserProvider(connection.provider, undefined, { cacheTimeout: -1, pollingInterval: 20 })
  const close = async () => { provider.destroy(); await connection.close() }
  try {
    const [judge, agent, user] = await Promise.all([0, 1, 2].map(n => provider.getSigner(n)))
    if ((await provider.getNetwork()).chainId !== 31337n) throw new Error('Local chain required')
    const demo = fork ? null : await deploy(judge, 'DemoCourt')
    const core = fork?.core ?? demo.target
    const evidence = fork?.evidence ?? demo.target
    const registry = new Contract(fork?.registry ?? demo.target, registryAbi, judge)
    const ballot = template(core, 31337)
    const registration = await (await registry.setDisputeTemplate('', ballot, '')).wait()
    const { id, data } = eventArgs(registration, registry, 'DisputeTemplate')
    if (data !== ballot) throw new Error('Unexpected ballot')
    const bond = await deploy(judge, 'HushpassBond', core, evidence, id, fork?.courtId ?? 34)
    return { provider, bond, core, evidence, demo, user, agent, judge, close }
  } catch (error) {
    await close()
    throw error
  }
}
