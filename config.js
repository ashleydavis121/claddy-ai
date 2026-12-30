// Owner settings for Claddy AI. Change these, save, and upload the file again.
// Anything in this file can be seen by visitors, so never put a password or secret key here.
export const CONFIG = {
  // Leave empty: Claddy's AI runs on each visitor's own device (free, private, no accounts).
  // Or put the address of YOUR OWN AI server so every visitor uses it, for example 'https://ai.example.com/v1'.
  // It must speak the common "chat completions" format (Ollama, llama.cpp and vLLM all do) and allow your website's address.
  aiServer: '',
  aiServerModel: '',            // the model name on your server, for example 'qwen3:8b'

  // Optional: your own copy of the open model files, so visitors download them from you instead of huggingface.co.
  // Put each model in a folder of the same name, for example https://files.example.com/models/Qwen3-1.7B-q4f16_1-MLC/
  modelFiles: '',

  // Optional: your own picture-making server with an /images/generations address (LocalAI, for example).
  imageServer: '',
  imageServerModel: '',

  // Optional: a payment page of yours for Claddy AI Pro, for example a Stripe payment link.
  proLink: '',
  proPrice: '',                 // shown beside the button, for example '£9.99 a month'
};
