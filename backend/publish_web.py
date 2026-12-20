"""Publish a production build using SAM outputs. Requires explicit --publish."""

import argparse
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import boto3
import httpx


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("stack")
    parser.add_argument("--region", required=True)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    aws = boto3.Session(region_name=args.region)
    stack = aws.client("cloudformation").describe_stacks(StackName=args.stack)[
        "Stacks"
    ][0]
    outputs = {row["OutputKey"]: row["OutputValue"] for row in stack["Outputs"]}
    env = dict(
        os.environ,
        VITE_API_URL=outputs["ApiUrl"],
        VITE_USER_POOL_ID=outputs["UserPoolId"],
        VITE_USER_POOL_CLIENT_ID=outputs["UserPoolClientId"],
        VITE_SCANS=outputs["OutfitScans"],
        VITE_ALERTS=outputs["AutomaticAlerts"],
    )
    frontend = Path(__file__).resolve().parents[1] / "frontend"
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise SystemExit("Install Node and npm first.")
    subprocess.run(
        [npm, "run", "build", "--", "--outDir", "dist-cloud"],
        cwd=frontend,
        env=env,
        check=True,
    )
    if not args.publish:
        print("Built frontend/dist-cloud. No upload requested.")
        return
    if "HostingId" not in outputs:
        raise SystemExit("Custom origin configured. Publish dist-cloud to that host.")
    client = aws.client("amplify")
    target = {"appId": outputs["HostingId"], "branchName": "production"}
    with tempfile.TemporaryDirectory() as directory:
        package = shutil.make_archive(
            str(Path(directory) / "web"), "zip", frontend / "dist-cloud"
        )
        job = client.create_deployment(**target)
        response = httpx.put(
            job["zipUploadUrl"],
            content=Path(package).read_bytes(),
            timeout=120,
            headers={"Content-Type": "application/zip"},
        )
        if not response.is_success:
            raise SystemExit(f"Upload failed with status {response.status_code}")
        client.start_deployment(**target, jobId=job["jobId"])
        print("Deployment started", job["jobId"], outputs["WebsiteUrl"])


if __name__ == "__main__":
    main()
