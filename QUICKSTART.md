# Quick Start Guide
# Smart Traffic Control System with Python ML Backend

## Installation (One-Time Setup)

### Windows:
1. Double-click `setup.bat`
2. Wait for dependencies to install

### Mac/Linux:
```bash
pip install -r requirements.txt
```

## Running the System

### Windows:
Double-click `start.bat`

### Mac/Linux:
```bash
python app.py
```

## Access the Application

Open browser to: **http://localhost:5000**

## What You'll See

1. **Backend Console**:
   - ML model training status
   - API endpoint initialization
   - Server running confirmation

2. **Frontend (Browser)**:
   - Interactive traffic intersection
   - Real-time vehicle simulation
   - ML decision dashboard
   - Performance metrics

## Features

✅ **Python Flask Backend** - Professional web server  
✅ **scikit-learn ML Model** - Random Forest classifier  
✅ **REST API** - Real-time priority prediction  
✅ **Adaptive Control** - Dynamic signal timing  
✅ **Live Visualization** - Animated traffic flow  

## API Testing

### Test ML Prediction:
```bash
curl -X POST http://localhost:5000/api/predict-priority \
  -H "Content-Type: application/json" \
  -d "{\"direction\":\"north\",\"queue_length\":10,\"avg_wait_time\":25,\"recent_demand\":2.5,\"time_since_service\":15}"
```

### Get Model Info:
```bash
curl http://localhost:5000/api/model-info
```

## Troubleshooting

**Port 5000 already in use?**
- Edit `app.py`, change port on line 275
- Or kill the process using port 5000

**Dependencies failed to install?**
- Update pip: `python -m pip install --upgrade pip`
- Try again: `pip install -r requirements.txt`

**Backend won't start?**
- Check Python version: `python --version` (need 3.8+)
- Install missing packages individually

## File Structure

```
minproject/
├── app.py                 # Python Flask backend + ML
├── requirements.txt       # Python dependencies
├── setup.bat             # Windows installer
├── start.bat             # Windows launcher
├── templates/            # Flask HTML templates
│   └── index.html
├── static/               # CSS & JavaScript
│   ├── css/style.css
│   └── js/app.js
└── traffic_model.pkl     # Trained ML model (auto-generated)
```

## For Presentation

**Highlight these points:**
- Real ML implementation (not simulated)
- scikit-learn Random Forest (100 trees)
- RESTful API architecture
- Full-stack development (Python + JavaScript)
- Production-ready code structure

**Demo flow:**
1. Show backend starting (ML model loading)
2. Open browser to http://localhost:5000
3. Start simulation
4. Point out ML decisions in real-time
5. Show API responses in browser console (F12)
6. Explain Random Forest priority prediction

## Additional Resources

- Full documentation: `README.md`
- API documentation: See README.md "API Endpoints" section
- Code comments: Extensive inline documentation

---

**Ready to impress! 🎓🚦**
