-- Compile one mathplot block to data for the browser. Formulas never run as Lua.
local functions = {sin=true, cos=true, tan=true, exp=true, log=true, sqrt=true, abs=true}
local controls = {slider=true, play=true, number=true, text=true, toggle=true, choice=true, button=true, state=true}
local reserved = {
  title=true, x=true, y=true, pi=true, point=true, widget=true, embed=true, readout=true,
  ["if"]=true, ["true"]=true, ["false"]=true,
}
local comparisons = {["=="]=true, ["!="]=true, ["<="]=true, [">="]=true, ["<"]=true, [">"]=true}
local precedence = {["+"]=2, ["-"]=2, ["*"]=3, ["/"]=3, ["^"]=5}
for op in pairs(comparisons) do precedence[op] = 1 end

local blockedKeys = {__proto__=true, constructor=true, prototype=true}
-- These hyphenated names belong to SVG and MathML rather than custom elements.
local reservedTags = {
  ["annotation-xml"]=true, ["color-profile"]=true, ["font-face"]=true,
  ["font-face-src"]=true, ["font-face-uri"]=true, ["font-face-format"]=true,
  ["font-face-name"]=true, ["missing-glyph"]=true,
}
local escapes = {n="\n", r="\r", t="\t", ["\\"]="\\", ['"']='"', ["'"]="'"}

local function readString(line, start, fail)
  local delimiter = line:sub(start, start)
  local parts = {}
  local i = start + 1
  while i <= #line do
    local char = line:sub(i, i)
    if char == delimiter then return {"literal", table.concat(parts)}, i + 1 end
    if char == "\\" then
      i = i + 1
      char = escapes[line:sub(i, i)]
      if not char then fail("unknown escape in string at column " .. i) end
    end
    table.insert(parts, char)
    i = i + 1
  end
  fail("unterminated string at column " .. start)
end

local function tokenize(line, fail)
  local tokens = {}
  local i = 1
  while i <= #line do
    local letter = line:sub(i, i)
    local name = line:match("^[A-Za-z_][A-Za-z0-9_]*", i)
    local pair = line:sub(i, i + 1)
    if letter:match("%s") then
      i = i + 1
    elseif name then
      table.insert(tokens, name)
      i = i + #name
    elseif letter == '"' or letter == "'" then
      local token
      token, i = readString(line, i, fail)
      table.insert(tokens, token)
    elseif pair == ".." or comparisons[pair] and #pair == 2 then
      table.insert(tokens, pair)
      i = i + 2
    elseif letter:match("%d") or line:match("^%.%d", i) then
      -- Read 1..2 as bounds, while accepting both 1.5 and .5 in formulas.
      local literal = line:match("^(%d+)%.%.", i) or line:match("^%d+%.?%d*", i) or line:match("^%.%d+", i)
      local exponent = line:match("^[eE][+-]?%d+", i + #literal)
      if exponent then literal = literal .. exponent end
      local number = tonumber(literal)
      if not number or number == math.huge then fail("expected a finite number, found " .. literal) end
      table.insert(tokens, number)
      i = i + #literal
    elseif letter:match("[+%-%*/%^%(%)=,:.<>]") then
      table.insert(tokens, letter)
      i = i + 1
    else
      fail(("unexpected character %q at column %d"):format(letter, i))
    end
  end
  return tokens
end

local Reader = {}
Reader.__index = Reader

local function readLine(line, fail, parameters)
  return setmetatable({tokens=tokenize(line, fail), pos=1, fail=fail, parameters=parameters}, Reader)
end

function Reader:peek(offset)
  return self.tokens[self.pos + (offset or 0)]
end

function Reader:advance()
  local token = self:peek()
  self.pos = self.pos + 1
  return token
end

function Reader:found()
  local token = self:peek()
  if type(token) == "table" then return ("%q"):format(token[2]) end
  return token ~= nil and ("'" .. tostring(token) .. "'") or "end of line"
end

function Reader:take(token)
  if self:peek() ~= token then return false end
  self:advance()
  return true
end

function Reader:expect(token)
  if not self:take(token) then self.fail("expected '" .. token .. "', found " .. self:found()) end
end

function Reader:finish()
  if self:peek() ~= nil then self.fail("unexpected " .. self:found() .. " after the statement") end
end

function Reader:identifier()
  local token = self:peek()
  if type(token) ~= "string" or not token:match("^[A-Za-z_]") then
    self.fail("expected a name, found " .. self:found())
  end
  return self:advance()
end

function Reader:dataKey()
  local key = self:identifier()
  if blockedKeys[key] then self.fail("reserved data key '" .. key .. "'") end
  return key
end

-- Bounds, input settings and definition arguments take literals. A parameter
-- is resolved only where the author wrote a value, never inside labels or keys.
function Reader:literal(kind)
  local negative = self:take("-")
  local signed = negative or self:take("+")
  local token = self:peek()
  local value
  if type(token) == "number" then value = token
  elseif type(token) == "table" then value = token[2]
  elseif token == "true" or token == "false" then value = token == "true"
  elseif token ~= nil then value = self.parameters[token] end
  if value == nil then
    self.fail("expected " .. (kind or "a literal value") .. ", found " .. self:found())
  end
  if signed and type(value) ~= "number" then self.fail("only a number can have a leading sign") end
  if kind and type(value) ~= kind then self.fail("expected " .. kind .. ", found " .. self:found()) end
  self:advance()
  if negative then return -value end
  return value
end

local function checkName(name, fail)
  -- The state constructor, actions and definition headers are contextual so
  -- formulas written before their introduction keep their original bindings.
  if reserved[name] or functions[name] or (controls[name] and name ~= "state") then
    fail("'" .. name .. "' is reserved")
  end
end

local function compilePlot(source, parameters, lineOffset, report)
  -- An empty Pandoc list serializes as [] instead of {}.
  local function list() return pandoc and pandoc.List() or {} end
  local plot = {controls=list(), statements=list()}
  local names, writable = {}, {}
  local lineNumber = lineOffset
  local hasGraph, hasWidgetOutput = false, false
  local function fail(message) report(lineNumber, message) end

  local function parseLine(line)
    if line:match("^%s*$") then return end
    local title = line:match("^%s*title%s*:%s*(.-)%s*$")
    if title then
      if plot.title then fail("title is already set") end
      if title == "" then fail("expected text after 'title:'") end
      plot.title = title
      return
    end
    local input = readLine(line, fail, parameters)

    -- Powers associate rightward and bind more tightly than a leading sign.
    local function expression(minimum, bindsX)
      local token = input:peek()
      local left
      if input:take("-") then
        left = {"neg", expression(4, bindsX)}
      elseif input:take("+") then
        left = expression(4, bindsX)
      elseif input:take("(") then
        left = expression(1, bindsX)
        input:expect(")")
      elseif type(token) == "number" then
        left = {"num", input:literal("number")}
      elseif type(token) == "table" then
        left = token
        input:advance()
      elseif input:take("true") or input:take("false") then
        left = {"literal", token == "true"}
      elseif input:take("if") then
        input:expect("(")
        local condition = expression(1, bindsX)
        input:expect(",")
        local yes = expression(1, bindsX)
        input:expect(",")
        local no = expression(1, bindsX)
        input:expect(")")
        left = {"if", condition, yes, no}
      elseif type(token) == "string" and token:match("^[A-Za-z_]") then
        input:advance()
        if input:take("(") then
          if not functions[token] and names[token] ~= "curve" then fail("unknown function '" .. token .. "'") end
          left = {"call", token, expression(1, bindsX)}
          input:expect(")")
        elseif parameters[token] ~= nil then
          local value = parameters[token]
          left = {type(value) == "number" and "num" or "literal", value}
        else
          if token ~= "pi" and not (bindsX and token == "x") and names[token] ~= "scalar" then
            fail("unknown scalar '" .. token .. "'")
          end
          left = {"var", token}
        end
      else
        fail("expected a formula, found " .. input:found())
      end
      while input:take(".") do left = {"field", left, input:dataKey()} end
      while (precedence[input:peek()] or 0) >= minimum do
        local op = input:peek()
        input:advance()
        local nextMinimum = precedence[op] + (op == "^" and 0 or 1)
        left = {op, left, expression(nextMinimum, bindsX)}
      end
      return left
    end

    local function widget(name)
      input:expect("(")
      local tag = input:literal("string")
      if not tag:match("^[a-z][a-z0-9._-]*$") or not tag:find("-", 1, true) or reservedTags[tag] then
        fail("expected a lowercase hyphenated custom element name, found '" .. tag .. "'")
      end
      local props = {}
      while input:take(",") do
        local key = input:dataKey()
        if props[key] then fail("duplicate widget parameter '" .. key .. "'") end
        input:expect("=")
        props[key] = expression(1, false)
      end
      input:expect(")")
      table.insert(plot.statements, {kind="widget", name=name, tag=tag, props=props})
      hasWidgetOutput = true
    end

    local function control(name, kind)
      input:expect("(")
      local entry = {kind=kind, name=name}
      if kind == "slider" or kind == "play" then
        entry.min = input:literal("number")
        input:expect(",")
        entry.max = input:literal("number")
        if entry.min >= entry.max then fail(kind .. " bounds must increase") end
        entry.value = entry.min
        if input:take(",") then entry.value = input:literal("number")
        elseif kind == "slider" then fail("slider needs an initial value") end
        entry.step = (entry.max - entry.min) / 100
        if input:take(",") then entry.step = input:literal("number") end
        if entry.value < entry.min or entry.value > entry.max then fail("initial value must be within the control bounds") end
        if entry.step <= 0 or entry.step == math.huge then fail("control step must be positive and finite") end
      elseif kind == "number" then
        entry.value = input:literal("number")
      elseif kind == "text" then
        entry.value = input:literal("string")
      elseif kind == "toggle" then
        entry.value = input:literal("boolean")
      elseif kind == "state" then
        entry.value = input:literal()
      elseif kind == "button" then
        entry.label = input:literal("string")
        if not entry.label:match("%S") then fail("button needs a label") end
        entry.value = 0
      elseif kind == "choice" then
        entry.value = input:literal("string")
        entry.options = {entry.value}
        local seen = {[entry.value]=true}
        if input:peek() ~= "," then fail("choice needs at least two different options") end
        while input:take(",") do
          local option = input:literal("string")
          if seen[option] then fail("duplicate choice option '" .. option .. "'") end
          seen[option] = true
          table.insert(entry.options, option)
        end
      end
      input:expect(")")
      table.insert(plot.controls, entry)
      writable[name] = kind ~= "button"
      if kind ~= "state" then hasWidgetOutput = true end
    end

    local name = input:identifier()
    if (name == "x" or name == "y") and input:take(":") then
      if plot[name] then fail(name .. " bounds are already set") end
      local low = input:literal("number")
      input:expect("..")
      local high = input:literal("number")
      if low >= high then fail(name .. " bounds must increase") end
      plot[name] = {low, high}
    elseif name == "point" then
      input:expect("(")
      local x = expression(1, false)
      input:expect(",")
      local y = expression(1, false)
      input:expect(")")
      table.insert(plot.statements, {kind="point", x=x, y=y})
      hasGraph = true
    elseif name == "shade" and input:peek() == "(" and input:peek(3) ~= "=" then
      input:expect("(")
      local curve = input:identifier()
      if names[curve] ~= "curve" then fail("shade needs an earlier curve named '" .. curve .. "'") end
      input:expect(")")
      table.insert(plot.statements, {kind="shade", name=curve})
    elseif name == "on" and input:peek() == "button" then
      input:expect("button")
      input:expect("(")
      local label = input:literal("string")
      if not label:match("%S") then fail("button needs a label") end
      input:expect(")")
      input:expect("set")
      local assignments, seen = {}, {}
      repeat
        local target = input:identifier()
        if not writable[target] then fail("'" .. target .. "' must be an earlier writable input or state") end
        if seen[target] then fail("duplicate assignment to '" .. target .. "'") end
        seen[target] = true
        input:expect("=")
        table.insert(assignments, {name=target, expr=expression(1, false)})
      until not input:take(",")
      table.insert(plot.statements, {kind="action", label=label, assignments=assignments})
      hasWidgetOutput = true
    elseif name == "widget" then
      widget()
    elseif name == "embed" then
      input:expect("(")
      local source = input:literal("string")
      input:expect(",")
      local label = input:literal("string")
      local height = 300
      if input:take(",") then height = input:literal("number") end
      input:expect(")")
      if not source:match("%S") then fail("embed needs a path or URL") end
      if not label:match("%S") then fail("embed needs an accessible title") end
      if height <= 0 then fail("embed height must be positive") end
      table.insert(plot.statements, {kind="embed", source=source, label=label, height=height})
      hasWidgetOutput = true
    elseif name == "readout" then
      input:expect("(")
      local label = input:literal("string")
      input:expect(",")
      local expr = expression(1, false)
      input:expect(")")
      table.insert(plot.statements, {kind="readout", label=label, expr=expr})
      hasWidgetOutput = true
    else
      checkName(name, fail)
      if parameters[name] ~= nil then fail("'" .. name .. "' is a definition parameter") end
      if names[name] then fail("'" .. name .. "' is already defined") end
      local curve = input:take("(")
      if curve then
        input:expect("x")
        input:expect(")")
        hasGraph = true
      end
      input:expect("=")
      local kind = input:peek()
      if not curve and controls[kind] and input:peek(1) == "(" and names[kind] ~= "curve" then
        input:advance()
        control(name, kind)
      elseif not curve and input:take("widget") then
        widget(name)
      else
        local expr = expression(1, curve)
        table.insert(plot.statements, {kind=curve and "curve" or "let", name=name, expr=expr})
      end
      names[name] = curve and "curve" or "scalar"
    end
    input:finish()
  end
  for line in (source .. "\n"):gmatch("([^\n]*)\n") do
    lineNumber = lineNumber + 1
    parseLine(line)
  end
  if hasGraph or plot.x or plot.y then
    for _, axis in ipairs({"x", "y"}) do
      if not plot[axis] then fail("missing " .. axis .. " bounds") end
    end
  elseif not hasWidgetOutput then
    fail("add a control, widget, readout, or a plot with axis bounds")
  end
  return plot
end

-- A registry belongs to one document. Definitions hold source and typed
-- defaults; every use compiles a fresh instance in its own lexical scope.
local function compile(source, figureNumber, registry)
  registry = registry or {}
  local function report(line, message)
    local figure = figureNumber and ("Figure %d, "):format(figureNumber) or ""
    -- Quarto redefines error() as a logger. A failed assertion stops the render.
    assert(false, ("%smathplot line %d: %s"):format(figure, line, message))
  end
  local first = source:find("%S") or 1
  local header = source:sub(first):match("^[^\n]*")
  local directive = header:match("^([A-Za-z_][A-Za-z0-9_]*)%s+[A-Za-z_]")
  if directive ~= "define" and directive ~= "use" then return compilePlot(source, {}, 0, report) end

  local _, newlines = source:sub(1, first - 1):gsub("\n", "")
  local headerLine = newlines + 1
  local function fail(message) report(headerLine, message) end
  local input = readLine(header, fail, {})
  input:expect(directive)
  local name = input:identifier()
  checkName(name, fail)
  local definition = registry[name]
  if directive == "define" and definition then fail("duplicate widget definition '" .. name .. "'") end
  if directive == "use" and not definition then fail("unknown widget definition '" .. name .. "'") end
  input:expect("(")
  local args = {}
  if not input:take(")") then
    repeat
      local key = input:identifier()
      checkName(key, fail)
      if args[key] ~= nil then fail("duplicate parameter '" .. key .. "'") end
      if definition and definition.defaults[key] == nil then fail("unknown parameter '" .. key .. "' for " .. name) end
      input:expect("=")
      args[key] = input:literal(definition and type(definition.defaults[key]) or nil)
    until not input:take(",")
    input:expect(")")
  end
  input:finish()
  local body = source:sub(first + #header + 1)
  if directive == "define" then
    local spec = compilePlot(body, args, headerLine, report)
    registry[name] = {body=body, offset=headerLine, defaults=args}
    return spec, true
  end
  if body:match("%S") then fail("'use' must be the only statement in its block") end
  for key, value in pairs(definition.defaults) do
    if args[key] == nil then args[key] = value end
  end
  return compilePlot(definition.body, args, definition.offset, function(line, message)
    fail(("use %s, definition line %d: %s"):format(name, line, message))
  end)
end

return {compile=compile}
