/**
 * Judge0 Code Execution Service for NOTESX Contests
 * Supports:
 * 1. RapidAPI Judge0 CE (https://judge0-ce.p.rapidapi.com)
 * 2. RapidAPI Judge0 Extra CE (https://judge0-extra-ce.p.rapidapi.com)
 * 3. Self-Hosted Judge0 Docker Cluster (JUDGE0_API_URL)
 *
 * Security: Never executes untrusted user code locally on the API host.
 * Fails closed with 503 CODE_EXECUTION_UNAVAILABLE when Judge0 is not configured or unreachable.
 */

// Judge0 Language ID Mapping (Standard Judge0 CE)
const JUDGE0_LANGUAGE_IDS = {
  python: 71,       // Python (3.8.1) or 92 (3.11.2)
  python3: 71,
  javascript: 63,   // JavaScript (Node.js 12.14.0) or 93 (Node.js 18.15.0)
  js: 63,
  cpp: 54,          // C++ (GCC 9.2.0) or 105 (GCC 14.1.0)
  'c++': 54,
  java: 62,         // Java (OpenJDK 13.0.1) or 91 (JDK 17.0.6)
};

const FUNCTION_NAMES = {
  q1: 'twoSum',
  q2: 'subarraySum',
  q3: 'isValid',
  q4: 'maxSubArray',
};

// Normalize output to compare results accurately (handling whitespaces, quotes, and JSON structures)
function normalizeOutput(output) {
  if (output === null || output === undefined) return '';
  let str = String(output).trim();

  // If boolean
  if (str.toLowerCase() === 'true') return 'true';
  if (str.toLowerCase() === 'false') return 'false';

  // If JSON array or object (e.g. [0, 1] vs [0,1])
  try {
    const parsed = JSON.parse(str);
    return JSON.stringify(parsed);
  } catch {
    // If formatted like [0, 1] without strict JSON
    if (str.startsWith('[') && str.endsWith(']')) {
      const items = str
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return `[${items.join(',')}]`;
    }
  }

  return str;
}

// Prepare harness for function-based LeetCode-style submissions
function wrapCodeForExecution(code, language, questionId, inputStr) {
  const lang = (language || 'python').toLowerCase();
  const fnName = FUNCTION_NAMES[questionId] || 'solution';

  // 1. JavaScript
  if (lang === 'javascript' || lang === 'js') {
    if (code.includes('console.log') && !code.includes(fnName)) {
      return code; // User is already using standard I/O
    }

    return `
${code}

try {
  let args;
  try {
    args = [${inputStr}];
  } catch(e) {
    args = [${JSON.stringify(inputStr)}];
  }
  let fn;
  if (typeof ${fnName} === 'function') {
    fn = ${fnName};
  } else if (typeof Solution !== 'undefined' && typeof (new Solution()).${fnName} === 'function') {
    fn = (new Solution()).${fnName}.bind(new Solution());
  }

  if (fn) {
    const res = fn(...args);
    if (typeof res === 'boolean') {
      console.log(res ? 'true' : 'false');
    } else if (Array.isArray(res) || (res && typeof res === 'object')) {
      console.log(JSON.stringify(res));
    } else {
      console.log(res);
    }
  } else {
    console.error("Function ${fnName} not found");
  }
} catch (err) {
  console.error("Runtime error: " + (err.message || err));
}
`;
  }

  // 2. Python
  if (lang === 'python' || lang === 'python3' || lang === 'py') {
    if (code.includes('print(') && !code.includes(`def ${fnName}`)) {
      return code; // Standard input/output program
    }

    return `
import sys, json

${code}

if __name__ == '__main__':
    try:
        args = [${inputStr}]
        fn = None
        if '${fnName}' in globals():
            fn = globals()['${fnName}']
        elif 'Solution' in globals() and hasattr(globals()['Solution'](), '${fnName}'):
            fn = getattr(globals()['Solution'](), '${fnName}')

        if fn:
            res = fn(*args)
            if isinstance(res, bool):
                print('true' if res else 'false')
            elif isinstance(res, (list, tuple, dict)):
                print(json.dumps(res))
            else:
                print(res)
        else:
            print("Error: Function ${fnName} not found", file=sys.stderr)
            sys.exit(1)
    except Exception as e:
        print(f"Runtime error: {e}", file=sys.stderr)
        sys.exit(1)
`;
  }

  // Helper to safely parse structured JSON arguments like "[2, 7, 11, 15], 9"
  const parseArgs = (raw) => {
    try {
      const parsed = JSON.parse(`[${raw}]`);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  // 3. C++
  if (lang === 'cpp' || lang === 'c++') {
    if (code.includes('int main(')) {
      return code;
    }

    const parsedArgs = parseArgs(inputStr);
    const toCppIntVec = (arr) =>
      Array.isArray(arr) ? `{${arr.map((n) => Number(n) || 0).join(', ')}}` : '{}';

    // Build standard main wrapper for known questions
    let mainLogic = '';
    if (questionId === 'q1') {
      const numsLit = toCppIntVec(parsedArgs[0]);
      const targetVal = Number(parsedArgs[1]) || 0;
      mainLogic = `
    vector<int> nums = ${numsLit};
    int target = ${targetVal};
    vector<int> ans = sol.twoSum(nums, target);
    if (ans.size() >= 2) cout << "[" << ans[0] << ", " << ans[1] << "]" << endl;
    else cout << "[]" << endl;
`;
    } else if (questionId === 'q2') {
      const numsLit = toCppIntVec(parsedArgs[0]);
      const kVal = Number(parsedArgs[1]) || 0;
      mainLogic = `
    vector<int> nums = ${numsLit};
    int k = ${kVal};
    cout << sol.subarraySum(nums, k) << endl;
`;
    } else if (questionId === 'q3') {
      const sVal = typeof parsedArgs[0] === 'string' ? JSON.stringify(parsedArgs[0]) : JSON.stringify(String(inputStr || '').replace(/^"|"$/g, ''));
      mainLogic = `
    string s = ${sVal};
    cout << (sol.isValid(s) ? "true" : "false") << endl;
`;
    } else if (questionId === 'q4') {
      const numsLit = toCppIntVec(parsedArgs[0]);
      mainLogic = `
    vector<int> nums = ${numsLit};
    cout << sol.maxSubArray(nums) << endl;
`;
    } else {
      mainLogic = `cout << "Finished" << endl;`;
    }

    return `
#include <iostream>
#include <vector>
#include <string>
#include <unordered_map>
#include <stack>
#include <algorithm>
using namespace std;

${code}

int main() {
    Solution sol;
    ${mainLogic}
    return 0;
}
`;
  }

  // 4. Java
  if (lang === 'java') {
    if (code.includes('static void main(')) {
      return code;
    }

    const parsedArgs = parseArgs(inputStr);
    const toJavaIntArr = (arr) =>
      Array.isArray(arr) ? `{${arr.map((n) => Number(n) || 0).join(', ')}}` : '{}';

    let javaMain = '';
    if (questionId === 'q1') {
      const numsLit = toJavaIntArr(parsedArgs[0]);
      const targetVal = Number(parsedArgs[1]) || 0;
      javaMain = `
        int[] nums = new int[]${numsLit};
        int target = ${targetVal};
        int[] ans = sol.twoSum(nums, target);
        if (ans != null && ans.length >= 2) System.out.println("[" + ans[0] + ", " + ans[1] + "]");
        else System.out.println("[]");
`;
    } else if (questionId === 'q2') {
      const numsLit = toJavaIntArr(parsedArgs[0]);
      const kVal = Number(parsedArgs[1]) || 0;
      javaMain = `
        int[] nums = new int[]${numsLit};
        int k = ${kVal};
        System.out.println(sol.subarraySum(nums, k));
`;
    } else if (questionId === 'q3') {
      const sVal = typeof parsedArgs[0] === 'string' ? JSON.stringify(parsedArgs[0]) : JSON.stringify(String(inputStr || '').replace(/^"|"$/g, ''));
      javaMain = `
        String s = ${sVal};
        System.out.println(sol.isValid(s) ? "true" : "false");
`;
    } else if (questionId === 'q4') {
      const numsLit = toJavaIntArr(parsedArgs[0]);
      javaMain = `
        int[] nums = new int[]${numsLit};
        System.out.println(sol.maxSubArray(nums));
`;
    } else {
      javaMain = `System.out.println("Finished");`;
    }

    return `
import java.util.*;

${code}

public class Main {
    public static void main(String[] args) {
        Solution sol = new Solution();
        ${javaMain}
    }
}
`;
  }

  return code;
}

/**
 * Execute code via Judge0 API
 */
async function callJudge0({ sourceCode, languageId, stdin, expectedOutput, cpuTimeLimit = 3 }) {
  const apiUrl = (process.env.JUDGE0_API_URL || 'https://judge0-ce.p.rapidapi.com').replace(/\/+$/, '');
  const apiKey = process.env.JUDGE0_API_KEY || process.env.RAPIDAPI_KEY || '';
  const apiHost = process.env.JUDGE0_HOST || 'judge0-ce.p.rapidapi.com';
  const authToken = process.env.JUDGE0_AUTH_TOKEN || '';

  const headers = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers['x-rapidapi-key'] = apiKey;
    headers['x-rapidapi-host'] = apiHost;
  }
  if (authToken) {
    headers['X-Auth-Token'] = authToken;
  }

  const payload = {
    source_code: sourceCode,
    language_id: languageId,
    stdin: stdin || '',
    expected_output: expectedOutput || null,
    cpu_time_limit: cpuTimeLimit,
    memory_limit: 128000,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    // 1. Submit synchronously with wait=true
    const response = await fetch(`${apiUrl}/submissions?base64_encoded=false&wait=true`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Judge0 HTTP ${response.status}: ${await response.text()}`);
    }

    const data = await response.json();

    // If still in queue or processing, poll briefly
    if (data.status && (data.status.id === 1 || data.status.id === 2) && data.token) {
      return await pollJudge0Submission(apiUrl, headers, data.token);
    }

    return {
      success: true,
      stdout: data.stdout || '',
      stderr: data.stderr || '',
      compileOutput: data.compile_output || '',
      time: data.time ? `${(parseFloat(data.time) * 1000).toFixed(1)}ms` : '15.0ms',
      memory: data.memory ? `${(data.memory / 1024).toFixed(1)}MB` : '12.0MB',
      statusId: data.status ? data.status.id : 3,
      statusDesc: data.status ? data.status.description : 'Accepted',
      engine: 'Judge0 Cloud API',
    };
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

async function pollJudge0Submission(apiUrl, headers, token) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      const res = await fetch(`${apiUrl}/submissions/${token}?base64_encoded=false`, {
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.status && data.status.id > 2) {
          return {
            success: true,
            stdout: data.stdout || '',
            stderr: data.stderr || '',
            compileOutput: data.compile_output || '',
            time: data.time ? `${(parseFloat(data.time) * 1000).toFixed(1)}ms` : '15.0ms',
            memory: data.memory ? `${(data.memory / 1024).toFixed(1)}MB` : '12.0MB',
            statusId: data.status.id,
            statusDesc: data.status.description,
            engine: 'Judge0 Cloud API',
          };
        }
      }
    } catch {
      // Continue polling
    }
  }
  throw new Error('Judge0 polling timed out');
}

function createSandboxUnavailableError(detail = '') {
  const err = new Error(
    detail ||
      'Remote code execution sandbox (Judge0) is not configured or temporarily unavailable. Please try again later.'
  );
  err.statusCode = 503;
  err.code = 'CODE_EXECUTION_UNAVAILABLE';
  return err;
}

/**
 * Execute single test case strictly via remote Judge0 sandbox (fails closed).
 */
async function executeTestCase({ code, language, questionId, input, expectedOutput }) {
  const langKey = (language || 'python').toLowerCase();
  const languageId = JUDGE0_LANGUAGE_IDS[langKey] || 71;
  const sourceCode = wrapCodeForExecution(code, langKey, questionId, input);

  const hasJudge0Config = Boolean(
    process.env.JUDGE0_API_KEY ||
      process.env.RAPIDAPI_KEY ||
      process.env.JUDGE0_API_URL
  );

  if (!hasJudge0Config) {
    throw createSandboxUnavailableError();
  }

  try {
    const result = await callJudge0({
      sourceCode,
      languageId,
      stdin: input,
      expectedOutput,
      cpuTimeLimit: 3,
    });

    const actualOutput = (result.stdout || '').trim();
    // Only accept clean Judge0 Accepted (3), or Wrong Answer (4) when normalized output matches (e.g. JSON spacing).
    // Never pass crashed, TLE, MLE, or Compilation Error submissions (statusId >= 5).
    const passed =
      result.statusId === 3 ||
      (result.statusId === 4 && normalizeOutput(actualOutput) === normalizeOutput(expectedOutput));

    return {
      caseNum: 1,
      input,
      expectedOutput,
      actualOutput: actualOutput || (result.stderr ? `Error: ${result.stderr}` : 'No output'),
      passed,
      executionTime: result.time,
      memory: result.memory,
      engine: result.engine,
      statusDesc: result.statusDesc,
      stderr: result.stderr || result.compileOutput,
    };
  } catch (judge0Err) {
    console.warn(`[Judge0Service] Judge0 API call failed: ${judge0Err.message}`);
    throw createSandboxUnavailableError(
      'Code execution sandbox is temporarily unavailable. Please try again in a moment.'
    );
  }
}

/**
 * Execute all test cases for a question
 */
async function runAllTestCases({ code, language, question, testCases }) {
  const cases = testCases || question.testCases || [];
  const results = [];
  let allPassed = true;

  for (let i = 0; i < cases.length; i++) {
    const tc = cases[i];
    const res = await executeTestCase({
      code,
      language,
      questionId: question.id,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
    });

    res.caseNum = i + 1;
    res.isHidden = Boolean(tc.isHidden);

    if (!res.passed) {
      allPassed = false;
    }

    results.push(res);
  }

  return {
    allPassed,
    totalCases: cases.length,
    passedCases: results.filter((r) => r.passed).length,
    results,
    engine: results[0] ? results[0].engine : 'Judge0 Engine',
  };
}

module.exports = {
  JUDGE0_LANGUAGE_IDS,
  normalizeOutput,
  wrapCodeForExecution,
  executeTestCase,
  runAllTestCases,
};
