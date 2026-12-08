#!/usr/bin/env bash
# Exit on error
set -o errexit

# Install Python backend dependencies
pip install -r requirements.txt

# Build Frontend React app
cd app/frontend
npm install
npm run build
cd ../..
