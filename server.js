const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuration
const CLICKUP_API_TOKEN = process.env.CLICKUP_API_TOKEN;
const ELEVENLABS_WEBHOOK_SECRET = process.env.ELEVENLABS_WEBHOOK_SECRET;
const CLICKUP_TEAM_ID = '9015548018';
const LEAD_INTAKE_LIST_ID = '901513394496';

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

// Debug endpoint
app.get('/debug/env', (req, res) => {
  res.json({
    CLICKUP_API_TOKEN: CLICKUP_API_TOKEN ? 'SET (length: ' + CLICKUP_API_TOKEN.length + ')' : 'NOT SET',
    ELEVENLABS_WEBHOOK_SECRET: ELEVENLABS_WEBHOOK_SECRET ? 'SET (length: ' + ELEVENLABS_WEBHOOK_SECRET.length + ')' : 'NOT SET',
    NODE_ENV: process.env.NODE_ENV || 'NOT SET'
  });
});

// Get actual ClickUp field structure
app.get('/clickup/fields', async (req, res) => {
  try {
    if (!CLICKUP_API_TOKEN) {
      return res.status(401).json({ error: 'ClickUp API token not configured' });
    }

    console.log('🔍 Fetching actual ClickUp field structure...');
    
    // Get custom fields for the list
    const fieldsResponse = await axios.get(`https://api.clickup.com/api/v2/list/${LEAD_INTAKE_LIST_ID}/field`, {
      headers: {
        'Authorization': CLICKUP_API_TOKEN
      }
    });

    const fields = fieldsResponse.data.fields || [];
    console.log(`Found ${fields.length} custom fields`);

    // Process each field to understand structure
    const fieldAnalysis = fields.map(field => {
      const analysis = {
        id: field.id,
        name: field.name,
        type: field.type,
        required: field.required || false
      };

      // For dropdown fields, get the actual option UUIDs
      if (field.type_config && field.type_config.options) {
        analysis.options = field.type_config.options.map(option => ({
          id: option.id,
          name: option.name,
          color: option.color
        }));
      }

      return analysis;
    });

    res.json({
      success: true,
      listId: LEAD_INTAKE_LIST_ID,
      fieldCount: fields.length,
      fields: fieldAnalysis
    });

  } catch (error) {
    console.error('❌ Error fetching ClickUp fields:', error.response?.data || error.message);
    res.status(500).json({ 
      error: 'Failed to fetch ClickUp fields',
      details: error.response?.data || error.message
    });
  }
});

// Test ClickUp token
app.post('/test-clickup-token', async (req, res) => {
  try {
    if (!CLICKUP_API_TOKEN) {
      return res.json({ error: 'CLICKUP_API_TOKEN not set' });
    }
    
    const response = await axios.get('https://api.clickup.com/api/v2/team', {
      headers: {
        'Authorization': CLICKUP_API_TOKEN
      }
    });
    
    res.json({ 
      success: true, 
      teams: response.data.teams?.length || 0,
      message: 'ClickUp API token is valid!'
    });
    
  } catch (error) {
    res.json({ 
      error: 'ClickUp API token is invalid or expired',
      status: error.response?.status,
      message: error.response?.data?.err || error.message
    });
  }
});

// Test task creation with proper structure
app.post('/test-task-creation', async (req, res) => {
  try {
    if (!CLICKUP_API_TOKEN) {
      return res.status(401).json({ error: 'ClickUp API token not configured' });
    }

    console.log('🧪 Testing task creation with proper ClickUp API structure...');

    // Create a simple test task first
    const testTaskPayload = {
      name: `Test Task - ${new Date().toISOString()}`,
      description: 'Test task created to verify API structure',
      status: 'Open'
    };

    const createResponse = await axios.post(
      `https://api.clickup.com/api/v2/list/${LEAD_INTAKE_LIST_ID}/task`,
      testTaskPayload,
      {
        headers: {
          'Authorization': CLICKUP_API_TOKEN,
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('✅ Test task created successfully');

    res.json({
      success: true,
      message: 'Test task created successfully',
      taskId: createResponse.data.id,
      taskUrl: createResponse.data.url
    });

  } catch (error) {
    console.error('❌ Task creation failed:', error.response?.data || error.message);
    res.status(500).json({
      error: 'Task creation failed',
      details: error.response?.data || error.message
    });
  }
});

// HMAC validation middleware
function validateHMAC(req, res, next) {
  if (!ELEVENLABS_WEBHOOK_SECRET) {
    console.log('Warning: No webhook secret configured, skipping HMAC validation');
    return next();
  }

  const signature = req.headers['x-elevenlabs-signature'];
  if (!signature) {
    return res.status(401).json({ error: 'Missing signature' });
  }

  const payload = JSON.stringify(req.body);
  const expectedSignature = crypto
    .createHmac('sha256', ELEVENLABS_WEBHOOK_SECRET)
    .update(payload)
    .digest('hex');

  if (signature !== expectedSignature) {
    return res.status(401).json({ error: 'Invalid signature' });
  }
  next();
}

// ElevenLabs webhook endpoint (to be rebuilt after field analysis)
app.post('/webhook/elevenlabs', validateHMAC, async (req, res) => {
  try {
    console.log('🎯 ElevenLabs webhook received - REBUILDING WITH PROPER API STRUCTURE');
    
    // For now, just acknowledge receipt
    res.json({ 
      success: true, 
      message: 'Webhook received - backend being rebuilt with proper ClickUp API structure',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Webhook processing error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 E2C Backend v2 running on port ${PORT}`);
  console.log('🔧 Properly researched ClickUp API implementation');
});
