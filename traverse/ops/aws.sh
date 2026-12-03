#!/usr/bin/env bash
# Runs the AWS CLI with the Traverse key from ~/.ssh/aws-ses.json (never printed). Usage: bash traverse/ops/aws.sh <aws args...>
set -euo pipefail
eval "$(python3 -I -c "import json,os;k=json.load(open(os.path.expanduser('~/.ssh/aws-ses.json')));print('export AWS_ACCESS_KEY_ID=%s AWS_SECRET_ACCESS_KEY=%s AWS_DEFAULT_REGION=%s'%(k['accessKeyId'],k['secretAccessKey'],k.get('region','us-east-2')))")"
export AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_CONFIG_FILE=/dev/null
exec "$HOME/.local/bin/aws" "$@"
