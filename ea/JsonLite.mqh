//+------------------------------------------------------------------+
//| JsonLite.mqh                                                     |
//| Minimal JSON helpers, purpose-built for the fixed response shape |
//| of GET /api/signals/pending (see packages/shared/src/types.ts).  |
//| Not a general-purpose JSON parser - do not reuse for arbitrary   |
//| JSON without re-checking these assumptions.                      |
//+------------------------------------------------------------------+
#property strict

// Returns the string value of "key":"value" inside json, or "" if not found.
string JsonGetString(const string json, const string key)
{
   string needle = "\"" + key + "\"";
   int pos = StringFind(json, needle);
   if(pos < 0) return "";
   int colon = StringFind(json, ":", pos + StringLen(needle));
   if(colon < 0) return "";
   int firstQuote = StringFind(json, "\"", colon + 1);
   if(firstQuote < 0) return "";
   int cursor = firstQuote + 1;
   string result = "";
   while(cursor < StringLen(json))
   {
      ushort ch = StringGetCharacter(json, cursor);
      if(ch == '\\')
      {
         cursor++;
         if(cursor < StringLen(json)) result += CharToString((uchar)StringGetCharacter(json, cursor));
         cursor++;
         continue;
      }
      if(ch == '"') break;
      result += CharToString((uchar)ch);
      cursor++;
   }
   return result;
}

// Returns the numeric value of "key":123.45 inside json, or 0 if not found.
double JsonGetNumber(const string json, const string key)
{
   string needle = "\"" + key + "\"";
   int pos = StringFind(json, needle);
   if(pos < 0) return 0;
   int colon = StringFind(json, ":", pos + StringLen(needle));
   if(colon < 0) return 0;
   int cursor = colon + 1;
   // skip whitespace
   while(cursor < StringLen(json) && StringGetCharacter(json, cursor) == ' ') cursor++;
   int start = cursor;
   while(cursor < StringLen(json))
   {
      ushort ch = StringGetCharacter(json, cursor);
      if((ch >= '0' && ch <= '9') || ch == '-' || ch == '+' || ch == '.' || ch == 'e' || ch == 'E')
      {
         cursor++;
         continue;
      }
      break;
   }
   return StringToDouble(StringSubstr(json, start, cursor - start));
}

// Returns the boolean value of "key":true/false inside json, default false.
bool JsonGetBool(const string json, const string key)
{
   string needle = "\"" + key + "\":true";
   return (StringFind(json, needle) >= 0);
}

// Returns true if "key":null appears for this key.
bool JsonIsNull(const string json, const string key)
{
   string needle = "\"" + key + "\":null";
   return (StringFind(json, needle) >= 0);
}

// Returns the raw substring of the object/array value for "key": {...} or "key": [...].
string JsonGetRaw(const string json, const string key)
{
   string needle = "\"" + key + "\"";
   int pos = StringFind(json, needle);
   if(pos < 0) return "";
   int colon = StringFind(json, ":", pos + StringLen(needle));
   if(colon < 0) return "";
   int cursor = colon + 1;
   while(cursor < StringLen(json) && StringGetCharacter(json, cursor) == ' ') cursor++;
   if(cursor >= StringLen(json)) return "";

   ushort openCh = StringGetCharacter(json, cursor);
   ushort closeCh = (openCh == '{') ? '}' : (openCh == '[') ? ']' : 0;
   if(closeCh == 0) return "";

   int depth = 0;
   int start = cursor;
   bool inString = false;
   for(; cursor < StringLen(json); cursor++)
   {
      ushort ch = StringGetCharacter(json, cursor);
      if(ch == '"' && (cursor == start || StringGetCharacter(json, cursor - 1) != '\\')) inString = !inString;
      if(inString) continue;
      if(ch == openCh) depth++;
      else if(ch == closeCh)
      {
         depth--;
         if(depth == 0) return StringSubstr(json, start, cursor - start + 1);
      }
   }
   return "";
}

// Splits a top-level JSON array of objects (e.g. "[{...},{...}]") into individual object strings.
int JsonSplitObjects(const string arrayJson, string &objects[])
{
   ArrayResize(objects, 0);
   int depth = 0;
   int start = -1;
   bool inString = false;
   int count = 0;
   for(int i = 0; i < StringLen(arrayJson); i++)
   {
      ushort ch = StringGetCharacter(arrayJson, i);
      if(ch == '"' && (i == 0 || StringGetCharacter(arrayJson, i - 1) != '\\')) inString = !inString;
      if(inString) continue;
      if(ch == '{')
      {
         if(depth == 0) start = i;
         depth++;
      }
      else if(ch == '}')
      {
         depth--;
         if(depth == 0 && start >= 0)
         {
            ArrayResize(objects, count + 1);
            objects[count] = StringSubstr(arrayJson, start, i - start + 1);
            count++;
            start = -1;
         }
      }
   }
   return count;
}

// Escapes a string for safe embedding inside a JSON string literal.
string JsonEscape(const string value)
{
   string result = value;
   StringReplace(result, "\\", "\\\\");
   StringReplace(result, "\"", "\\\"");
   StringReplace(result, "\n", "\\n");
   StringReplace(result, "\r", "");
   return result;
}
