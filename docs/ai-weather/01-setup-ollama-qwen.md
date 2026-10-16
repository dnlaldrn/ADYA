# Phase 1: Setting up Ollama and Qwen Model

## Overview
This phase covers the installation of Ollama, pulling the Qwen model, and verifying the local AI setup.

## Prerequisites
- Windows 10/11 or Linux/macOS (Ollama supports these)
- At least 4GB RAM (8GB recommended for larger models)
- Internet connection to download the model

## Steps

### 1. Install Ollama
1. Visit https://ollama.com/download
2. Download the Windows installer (or use your platform's package manager)
3. Run the installer and follow the prompts
4. After installation, Ollama will run as a background service and be accessible at `http://localhost:11434`

### 2. Pull the Qwen Model
We recommend starting with `qwen2.5:3b-instruct` for a balance of capability and resource usage.
Open a terminal (Command Prompt, PowerShell, or Bash) and run:
```bash
ollama pull qwen2.5:3b-instruct
```
This will download the model (approximately 2GB for the 3B parameter version).

Alternative models:
- `qwen2.5:7b-instruct` (higher quality, ~4.5GB)
- `qwen2.5:1.5b-instruct` (faster, less RAM, ~1GB)

### 3. Verify the Installation
Check that Ollama is running and the model is available:
```bash
ollama list
```
You should see the Qwen model in the list.

Test the model with a simple prompt:
```bash
ollama run qwen2.5:3b-instruct "Hello, who are you?"
```
You should receive a response from the model.

### 4. Keep Ollama Running
Ollama runs as a service. Ensure it stays running for the subsequent phases.
You can check its status via the Ollama icon in the system tray (Windows) or by running `ollama serve` in a terminal (though the service should already be running).

## Troubleshooting
- **Port already in use**: If another service is using port 11434, change Ollama's port by setting the environment variable `OLLAMA_HOST` before starting.
- **Model not found**: Ensure you pulled the model correctly and spelled the name exactly.
- **Slow response**: The first request may be slower as the model loads into memory.

## Next Steps
Proceed to Phase 2: Creating the Weather API Endpoint using Open-Meteo.
