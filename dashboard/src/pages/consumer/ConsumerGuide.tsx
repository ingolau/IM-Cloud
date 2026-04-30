import { BookOpen, Copy } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import { useState } from 'react';

function CodeBlock({ code, language = 'bash' }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="bg-gray-900 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-800">
        <span className="text-xs text-gray-400 font-mono">{language}</span>
        <button onClick={handleCopy} className="flex items-center gap-1 text-xs text-gray-400 hover:text-white transition-colors">
          <Copy className="h-3.5 w-3.5" />
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-sm text-gray-100 font-mono leading-relaxed"><code>{code}</code></pre>
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return <span className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-brand-600 text-white text-sm font-bold mr-2">{n}</span>;
}

export default function ConsumerGuide() {
  return (
    <>
      <PageHeader title="Usage Guide" description="Learn how to use the IM-Cloud SDK for AI inference" />
      <div className="space-y-8 max-w-4xl">
        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-brand-50 rounded-lg"><BookOpen className="h-5 w-5 text-brand-600" /></div>
            <h2 className="text-lg font-semibold text-gray-900">Overview</h2>
          </div>
          <p className="text-sm text-gray-600 leading-relaxed">
            IM-Cloud is a decentralized GPU marketplace on Solana. As a consumer, you submit AI inference
            tasks (LLM text generation or image synthesis) and receive results at a fraction of traditional
            cloud costs. The SDK handles task submission, escrow payments, and result retrieval.
          </p>
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4"><StepNumber n={1} />Install the SDK</h2>
          <CodeBlock code="npm install @im-cloud/sdk" />
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4"><StepNumber n={2} />Initialize the Client</h2>
          <CodeBlock language="typescript" code={`import { IMCloudClient } from "@im-cloud/sdk";
import { Keypair } from "@solana/web3.js";

const wallet = Keypair.fromSecretKey(/* your keypair bytes */);

const client = new IMCloudClient({
  relayUrl: "https://relay.imcloud.network",
  wallet,
});`} />
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4"><StepNumber n={3} />Submit an Inference Task</h2>
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-gray-800 mb-2">LLM Text Generation</h3>
              <CodeBlock language="typescript" code={`const { taskId } = await client.submitTask({
  modelId: "llama3-8b",
  prompt: "Explain quantum computing in simple terms",
  parameters: { temperature: 0.7, max_tokens: 500 },
  bounty: 1000,
});
console.log("Task submitted:", taskId);`} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-800 mb-2">Image Generation</h3>
              <CodeBlock language="typescript" code={`const { taskId } = await client.submitTask({
  modelId: "stable-diffusion-v1-5",
  prompt: "A cyberpunk city at sunset, neon lights",
  parameters: { width: 512, height: 512, steps: 20 },
  bounty: 2000,
});`} />
            </div>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4"><StepNumber n={4} />Retrieve Results</h2>
          <CodeBlock language="typescript" code={`// Wait for result (polls automatically)
const result = await client.waitForResult(taskId);
console.log("Result:", result.data);
console.log("Proof:", result.proof);

// Or check status manually
const status = await client.getTaskStatus(taskId);
console.log("Status:", status.status);`} />
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4"><StepNumber n={5} />Available Models</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 pr-4 font-medium text-gray-700">Model ID</th>
                  <th className="text-left py-2 pr-4 font-medium text-gray-700">Type</th>
                  <th className="text-left py-2 pr-4 font-medium text-gray-700">Min VRAM</th>
                  <th className="text-left py-2 font-medium text-gray-700">Description</th>
                </tr>
              </thead>
              <tbody className="text-gray-600">
                <tr className="border-b border-gray-100"><td className="py-2 pr-4 font-mono text-xs">llama3-8b</td><td className="py-2 pr-4">LLM</td><td className="py-2 pr-4">8 GB</td><td className="py-2">Llama 3 8B Instruct</td></tr>
                <tr className="border-b border-gray-100"><td className="py-2 pr-4 font-mono text-xs">stable-diffusion-v1-5</td><td className="py-2 pr-4">Image</td><td className="py-2 pr-4">8 GB</td><td className="py-2">Stable Diffusion v1.5</td></tr>
                <tr className="border-b border-gray-100"><td className="py-2 pr-4 font-mono text-xs">stable-diffusion-xl</td><td className="py-2 pr-4">Image</td><td className="py-2 pr-4">12 GB</td><td className="py-2">Stable Diffusion XL</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4"><StepNumber n={6} />REST API Reference</h2>
          <p className="text-sm text-gray-600 mb-4">You can also interact with the relay directly via REST API:</p>
          <CodeBlock language="bash" code={`# Submit a task
curl -X POST https://relay.imcloud.network/api/v1/consumer/tasks \\
  -H "Content-Type: application/json" \\
  -d '{"consumer_pubkey":"YOUR_PUBKEY","model_id":"llama3-8b","prompt":"Hello","bounty":1000}'

# Check task status
curl https://relay.imcloud.network/api/v1/consumer/tasks/TASK_ID`} />
        </section>
      </div>
    </>
  );
}
