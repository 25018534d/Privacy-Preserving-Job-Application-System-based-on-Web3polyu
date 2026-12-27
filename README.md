# Privacy-Preserving Job Application System

Local demo for a PolyU internship credential. The university issues the full credential, the student reveals only the fields an employer needs, and the employer checks that presentation.

The React site is in `web`. It uses the Flask API from `DIDSYSTEM` and the local Anvil chain from `DIDContract`.

## Windows to leave open

Open three PowerShell windows, in this order. Leave each one running.

### 1. code for open windows

```
1. Anvil
powershell
$env:Path = "$env:USERPROFILE\.foundry\bin;" + $env:Path
cd C:\Users\USER\Desktop\poly\fyp\DIDContract
anvil -m "test test test test test test test test test test test junk" --steps-tracing --block-time 1

2. API
cd C:\Users\USER\Desktop\poly\fyp\DIDSYSTEM\api
.\myenv\Scripts\Activate.ps1
flask run```

3.Website
cd C:\Users\USER\Desktop\poly\fyp\Privacy-Preserving-Job-Application-System-based-on-Web3polyu\web
npm run dev

