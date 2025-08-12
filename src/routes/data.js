const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const DataProcessor = require('../services/dataProcessor');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = './data';
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // Keep original filename
    cb(null, file.originalname);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || path.extname(file.originalname).toLowerCase() === '.csv') {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'), false);
    }
  },
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB limit
  }
});

/**
 * Get available data files
 */
router.get('/files', async (req, res) => {
  try {
    const files = await DataProcessor.getAvailableDataFiles();
    res.json({ files });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Upload data file
 */
router.post('/upload', upload.single('dataFile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Validate the uploaded file by trying to load a sample
    const sampleData = await DataProcessor.loadTickData(req.file.path);
    
    if (!sampleData || sampleData.length === 0) {
      // Remove invalid file
      await fs.unlink(req.file.path);
      return res.status(400).json({ error: 'Invalid CSV format or empty file' });
    }

    res.json({
      message: 'File uploaded successfully',
      filename: req.file.filename,
      size: req.file.size,
      rows: sampleData.length
    });
  } catch (error) {
    // Clean up file if there was an error
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Error deleting invalid file:', unlinkError);
      }
    }
    
    res.status(500).json({ error: error.message });
  }
});

/**
 * Load and resample data
 */
router.post('/load', async (req, res) => {
  try {
    const { filename, timeframe = '1H' } = req.body;
    
    if (!filename) {
      return res.status(400).json({ error: 'Filename is required' });
    }

    const filePath = path.join('./data', filename);
    
    // Check if file exists
    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Load raw data
    const rawData = await DataProcessor.loadTickData(filePath);
    
    if (!rawData || rawData.length === 0) {
      return res.status(400).json({ error: 'No data found in file' });
    }

    // Resample data
    const resampledData = DataProcessor.resampleTickData(rawData, timeframe);
    
    if (!resampledData || resampledData.length === 0) {
      return res.status(400).json({ error: 'No data after resampling' });
    }

    res.json({
      message: 'Data loaded successfully',
      filename,
      timeframe,
      rawRows: rawData.length,
      resampledRows: resampledData.length,
      data: resampledData,
      dateRange: {
        start: resampledData[0].timestamp,
        end: resampledData[resampledData.length - 1].timestamp
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get sample data for preview
 */
router.get('/preview/:filename', async (req, res) => {
  try {
    const { filename } = req.params;
    const { rows = 10 } = req.query;
    
    const filePath = path.join('./data', filename);
    
    // Check if file exists
    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Load data
    const data = await DataProcessor.loadTickData(filePath);
    
    if (!data || data.length === 0) {
      return res.status(400).json({ error: 'No data found in file' });
    }

    // Return sample rows
    const sampleData = data.slice(0, parseInt(rows));
    
    res.json({
      filename,
      totalRows: data.length,
      sampleRows: sampleData.length,
      data: sampleData,
      dateRange: {
        start: data[0].timestamp,
        end: data[data.length - 1].timestamp
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Delete data file
 */
router.delete('/files/:filename', async (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = path.join('./data', filename);
    
    // Check if file exists
    try {
      await fs.access(filePath);
    } catch (error) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Delete file
    await fs.unlink(filePath);
    
    res.json({ message: 'File deleted successfully', filename });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Error handling middleware for multer
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 100MB.' });
    }
    return res.status(400).json({ error: error.message });
  }
  next(error);
});

module.exports = router;