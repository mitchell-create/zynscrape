# Push ZYN Scrape to GitHub

## Step 0: Install Git (if needed)

If `git` is not recognized, install Git for Windows: **https://git-scm.com/download/win**

Then restart PowerShell.

---

## Step 1: Create a new repo on GitHub

1. Go to **https://github.com/new**
2. **Repository name:** `zyn-scrape` (or any name you prefer)
3. **Description:** `Production-ready data pipeline for ZYN store locator`
4. Choose **Public**
5. **Do NOT** check "Add a README" or "Add .gitignore" (we already have these)
6. Click **Create repository**

## Step 2: Push your code from the project folder

Open PowerShell in your project folder and run:

```powershell
cd "C:\Users\mitch\OneDrive\Desktop\Zyn Scrape"

# Initialize git (if not already)
git init

# Add all files ( .env is ignored via .gitignore - your secrets stay local )
git add .
git commit -m "Initial commit: ZYN store locator pipeline"

# Add your GitHub repo as remote (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/zyn-scrape.git

# Push to GitHub
git branch -M main
git push -u origin main
```

**Replace `YOUR_USERNAME`** with your GitHub username (e.g. `mitchell-create`).

## Step 3: On the other PC

```powershell
git clone https://github.com/YOUR_USERNAME/zyn-scrape.git
cd zyn-scrape

# Install dependencies
npm install

# Copy env file and add your credentials
copy .env.example .env
# Edit .env with your SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY

# Run the pipeline
npm run init-grid   # if you need a fresh grid
npm run run-sweep   # or npm run dev
```

**Note:** `.env` is never pushed to GitHub. You must create it on each PC with your Supabase/OpenRouter credentials.
