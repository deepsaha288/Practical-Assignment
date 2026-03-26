# MERN CRUD + Terraform + GitHub Actions + Monitoring

This project uses the simplest practical deployment model for the assignment:
- App and MongoDB run with Docker Compose
- Infrastructure is created with Terraform
- GitHub Actions automates both infrastructure and app delivery
- Prometheus and Grafana run on the same EC2 instance for monitoring

## Architecture
- Local development and testing happen first on your machine
- Terraform creates one Ubuntu EC2 instance, VPC, subnet, route table, security group, and EBS volume
- The app workflow builds and publishes a Docker image
- EC2 pulls the image and runs the app, MongoDB, Prometheus, Grafana, Node Exporter, and cAdvisor

## Project Structure
- `mern-app/` - app code, Docker files, monitoring files
- `.github/workflows/ci-cd.yml` - app CI/CD workflow
- `.github/workflows/terraform-ec2.yml` - Terraform provisioning workflow
- `infra/terraform/` - Terraform files for AWS infrastructure

## Deployment Order
Follow this order exactly:

1. Set up and test locally
2. Provision EC2 with Terraform
3. SSH to EC2 and do first manual deployment
4. Configure GitHub Actions secrets and variables
5. Use GitHub Actions for automated app deployment
6. Start and verify Prometheus and Grafana on EC2

---

## 1. Local Setup and Testing

### 1.1 Install and run locally without Docker
```bash
cd mern-app
npm install
npm run lint
npm test
npm run dev
```

App URL:
- `http://localhost:5050`

### 1.2 Run locally with Docker
```bash
cd mern-app
docker compose up -d --build
```

This starts:
- App on `http://localhost:5050`
- MongoDB on `localhost:27017`

Stop local containers:
```bash
docker compose down
```

### 1.3 Verify MongoDB data locally
Connection string for MongoDB Compass:
```text
mongodb://admin:password@localhost:27017/?authSource=admin
```

Database details:
- Database: `mern-crud-db`
- Collection: `users`

Check with API:
```bash
curl http://localhost:5050/api/users
```

Check with Mongo shell:
```bash
docker exec -it mongodb mongosh -u admin -p password --authenticationDatabase admin
```

Inside Mongo shell:
```javascript
use mern-crud-db
db.users.find().pretty()
```

### 1.4 Verify monitoring locally
The app exposes Prometheus metrics at:
- `http://localhost:5050/metrics`

You can also run the monitoring stack locally if required:
```bash
cd mern-app
docker compose -f docker-compose.yaml -f docker-compose.monitoring.yml up -d --build
```

Local monitoring URLs:
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

Grafana default login:
- Username: `admin`
- Password: `admin123`

---

## 2. Terraform Setup on Local Machine

Do this before any automated deployment. First prove that infrastructure creation works from your machine.

### 2.1 Prerequisites
Install locally:
- Terraform
- AWS CLI

Configure AWS credentials locally:
```bash
aws configure
```

### 2.2 Prepare Terraform variables
Go to the Terraform folder:
```bash
cd infra/terraform
```

On PowerShell:
```powershell
Copy-Item terraform.tfvars.example terraform.tfvars
```

On Bash:
```bash
cp terraform.tfvars.example terraform.tfvars
```
### 2.3 Create EC2 from local machine
```bash
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
```

Get the EC2 public IP:
```bash
terraform output instance_public_ip
```

This Terraform setup creates:
- Ubuntu EC2 instance
- VPC and public subnet
- Internet gateway and route table
- Security group for ports `22`, `5050`, `3000`, and `9090`
- Root volume and extra EBS data volume

---

## 3. First Manual Deployment on EC2

Do this once after Terraform creates the machine. This proves the server is correct before automation.

### 3.1 SSH into EC2
```bash
ssh -i <path-to-key.pem> ubuntu@<EC2_PUBLIC_IP>
```

### 3.2 Clone the repository
```bash
git clone https://github.com/deepsaha288/Tummoc-Assignment.git Tummoc-Assignment
cd Tummoc-Assignment/mern-app
```

### 3.3 Start app, MongoDB, Prometheus, and Grafana
```bash
export DOCKER_IMAGE=deepsaha288/mern-crud:latest
docker compose -f docker-compose.deploy.yml -f docker-compose.monitoring.yml up -d
```

### 3.4 Verify services on EC2
App:
- `http://<EC2_PUBLIC_IP>:5050`

Prometheus:
- `http://<EC2_PUBLIC_IP>:9090`

Grafana:
- `http://<EC2_PUBLIC_IP>:3000`

Check running containers:
```bash
docker ps
```

Check MongoDB on EC2:
```bash
docker exec -it $(docker ps --filter "name=mongo" --format "{{.Names}}") mongosh -u admin -p password --authenticationDatabase admin
```

Inside Mongo shell:
```javascript
use mern-crud-db
db.users.find().pretty()
```

---

## 4. Automated Terraform Workflow with GitHub Actions

Use this after local Terraform has been understood. The workflow file is:
- `.github/workflows/terraform-ec2.yml`

### 4.1 Add GitHub Secrets
Add these under GitHub repository settings:
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `TF_VAR_KEY_NAME`

### 4.2 Terraform values source
For this workflow, keep infra values in:
- `infra/terraform/terraform.tfvars`

Set these there:
- `aws_region`
- `availability_zone`
- `instance_type`
- `allowed_ssh_cidrs`

Optional GitHub variable:
- `AWS_REGION` (if not set, workflow default is `us-east-1`)

Note:
- The workflow now reads `terraform.tfvars` from the repository.
- If `terraform.tfvars` is missing, it auto-copies `terraform.tfvars.example`.

### 4.3 Run the Terraform workflow
Open GitHub Actions and run:
- `Terraform EC2 Provision`

Choose:
- `action = apply`

What the workflow does:
1. checks formatting
2. runs `terraform init`
3. runs `terraform validate`
4. runs `terraform plan`
5. runs `terraform apply`
6. prints EC2 public IP in the workflow summary

### 4.4 Save the created EC2 IP
After workflow success, copy the public IP and keep it for app deployment.

---

## 5. Automated App CI/CD with GitHub Actions

The app workflow file is:
- `.github/workflows/ci-cd.yml`

### 5.1 Add GitHub Secrets
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`
- `EC2_HOST`
- `EC2_USER`
- `EC2_SSH_KEY`

Recommended values:
- `DOCKERHUB_USERNAME = deepsaha288`
- `EC2_HOST = <terraform-created-public-ip>`
- `EC2_USER = ubuntu`
- `EC2_SSH_KEY = contents of your PEM private key`

Repository examples in this README assume:
- GitHub username: `deepsaha288`
- Docker Hub username: `deepsaha288`

### 5.2 App workflow steps
On push to `main`, GitHub Actions will:
1. run lint
2. run tests
3. build Docker image
4. push image to Docker Hub
5. SSH into EC2
6. pull latest code
7. start app plus monitoring stack with Docker Compose

### 5.3 First automated deployment
After the secrets are set, push any change to `main`.

The workflow will deploy:
- MongoDB
- App container
- Prometheus
- Grafana
- Node Exporter
- cAdvisor

---

## 6. Prometheus and Grafana on EC2

Monitoring files are here:
- `mern-app/docker-compose.monitoring.yml`
- `mern-app/monitoring/prometheus.yml`

### 6.1 What is monitored
- EC2 host metrics through Node Exporter
- Docker/container metrics through cAdvisor
- App metrics through `/metrics`
- Prometheus self-metrics

### 6.2 URLs after deployment
- App: `http://<EC2_PUBLIC_IP>:5050`
- Prometheus: `http://<EC2_PUBLIC_IP>:9090`
- Grafana: `http://<EC2_PUBLIC_IP>:3000`

### 6.3 Grafana setup
Default credentials:
- Username: `admin`
- Password: `admin123`

After login:
1. open Grafana
2. go to Connections
3. add data source
4. choose Prometheus
5. set URL to `http://prometheus:9090`
6. save and test

### 6.4 Recommended dashboards
Use Grafana dashboards for:
- EC2 CPU and memory
- Docker container CPU and memory
- App request duration from Prometheus metric `http_request_duration_ms`
- Container restarts and basic host health

### 6.5 Logs
This setup gives metrics monitoring. For logs, use these commands on EC2:
```bash
docker compose -f docker-compose.deploy.yml -f docker-compose.monitoring.yml logs -f app
docker compose -f docker-compose.deploy.yml -f docker-compose.monitoring.yml logs -f mongo
docker compose -f docker-compose.deploy.yml -f docker-compose.monitoring.yml logs -f prometheus
docker compose -f docker-compose.deploy.yml -f docker-compose.monitoring.yml logs -f grafana
```

If you want centralized log collection later, add Loki + Promtail as the next step.

---

## 7. MongoDB Access Details

MongoDB credentials used in this project:
- Username: `admin`
- Password: `password`
- Host inside Docker network: `mongo`
- Port: `27017`
- Authentication database: `admin`

App connection string:
```text
mongodb://admin:password@mongo:27017
```

MongoDB Compass connection string on local machine:
```text
mongodb://admin:password@localhost:27017/?authSource=admin
```

Note:
- this project supports CRUD only
- there is no application login feature yet
- users are stored in MongoDB as normal documents

---

## 8. Quick Checklist

- local lint passes
- local tests pass
- local Docker build works
- local MongoDB stores user data
- Terraform creates EC2 successfully
- first manual EC2 deployment works
- GitHub Actions Terraform workflow works
- GitHub Actions app workflow works
- Prometheus opens on port `9090`
- Grafana opens on port `3000`
