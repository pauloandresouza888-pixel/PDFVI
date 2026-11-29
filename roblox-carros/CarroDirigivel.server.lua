--[[
	CarroDirigivel.server.lua
	-------------------------
	Transforma um carro importado (Model com MeshParts vindos dos .obj desta pasta)
	em um veículo dirigível no Roblox.

	ONDE COLOCAR: ServerScriptService

	O QUE ELE FAZ:
	  1. Cria um chassi invisível do tamanho do modelo importado.
	  2. Solda todos os MeshParts do modelo ao chassi (Massless + sem colisão),
	     para que o visual acompanhe a física sem brigar com ela.
	  3. Monta 4 rodas cilíndricas reais com HingeConstraint:
	       - traseiras: ActuatorType = Motor  (tração)
	       - dianteiras: knuckle com Servo (esterço) + roda livre
	  4. Adiciona um VehicleSeat e dirige lendo ThrottleFloat / SteerFloat.

	IMPORTANTE: o VehicleSeat sozinho NÃO move um carro feito com HingeConstraint.
	Ele só registra o input em ThrottleFloat/SteerFloat — quem aplica é este script.

	As rodas do .obj são apenas decorativas: este script cria rodas cilíndricas
	próprias porque a geometria importada nem sempre separa as 4 rodas de forma confiável.
]]

local RunService = game:GetService("RunService")

---------------------------------------------------------------- CONFIGURAÇÃO
local CONFIG = {
	NOME_MODELO   = "chevrolet-chevette", -- nome do Model importado, no Workspace
	VELOCIDADE    = 45,                    -- studs/s (raio da roda * spin)
	TORQUE_MOTOR  = 20000,                 -- força das rodas de tração
	ACELERACAO    = 40,                    -- rad/s² (finito: senão o carro destrava)
	ANGULO_MAX    = 28,                    -- graus de esterço
	-- Se o carro entrar de RÉ no Studio (acontece nos .obj marcados como
	-- "frente NÃO VERIFICADA"), deixe isto em true e o modelo é girado 180°.
	GIRAR_180     = false,
	TORQUE_SERVO  = 10000,
	VELOC_SERVO   = 6,
	RAIO_RODA     = 0.55,                  -- studs
	LARGURA_RODA  = 0.4,
	-- Ajuste fino da posição das rodas, em fração do tamanho do carro.
	-- Mude aqui se a roda ficar fora do lugar no SEU modelo.
	ENTRE_EIXOS   = 0.74,                  -- distância frente/trás (fração do comprimento)
	BITOLA        = 0.86,                  -- distância esquerda/direita (fração da largura)
	ALTURA_RODA   = 0.55,                  -- fração do raio acima do chão
}

---------------------------------------------------------------- UTILITÁRIOS
local function weld(a, b)
	local w = Instance.new("WeldConstraint")
	w.Part0 = a
	w.Part1 = b
	w.Parent = a
	return w
end

-- Hinge girando em torno do eixo X do Attachment0 (padrão do HingeConstraint)
local function hingeSpin(part0, part1, actuatorType)
	local a0 = Instance.new("Attachment")
	a0.Parent = part0
	local a1 = Instance.new("Attachment")
	a1.Parent = part1
	local h = Instance.new("HingeConstraint")
	h.Attachment0 = a0
	h.Attachment1 = a1
	h.ActuatorType = actuatorType
	h.LimitsEnabled = false
	h.Parent = part0
	return h
end

-- Hinge com eixo apontando para CIMA (usado no esterço)
local function hingeSteer(part0, part1)
	local rot = CFrame.Angles(0, 0, math.rad(90)) -- leva o eixo X para +Y
	local a0 = Instance.new("Attachment")
	a0.CFrame = rot
	a0.Parent = part0
	local a1 = Instance.new("Attachment")
	a1.CFrame = rot
	a1.Parent = part1
	local h = Instance.new("HingeConstraint")
	h.Attachment0 = a0
	h.Attachment1 = a1
	h.ActuatorType = Enum.ActuatorType.Servo
	h.ServoMaxTorque = CONFIG.TORQUE_SERVO
	h.AngularSpeed = CONFIG.VELOC_SERVO
	h.LimitsEnabled = false
	h.Parent = part0
	return h
end

local function wheel(name, cf)
	local p = Instance.new("Part")
	p.Name = name
	p.Shape = Enum.PartType.Cylinder       -- cilindro: eixo ao longo de X
	p.Size = Vector3.new(CONFIG.LARGURA_RODA, CONFIG.RAIO_RODA * 2, CONFIG.RAIO_RODA * 2)
	p.CFrame = cf
	p.Material = Enum.Material.SmoothPlastic
	p.Color = Color3.fromRGB(25, 25, 25)
	p.Anchored = false
	p.CanCollide = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CustomPhysicalProperties = PhysicalProperties.new(0.9, 0.6, 0.5)
	return p
end

---------------------------------------------------------------- MONTAGEM
local modelo = workspace:WaitForChild(CONFIG.NOME_MODELO)

-- gira o modelo no lugar se ele entrou de ré
if CONFIG.GIRAR_180 then
	modelo:PivotTo(modelo:GetPivot() * CFrame.Angles(0, math.rad(180), 0))
end

-- caixa do carro já importado
local _, size = modelo:GetBoundingBox()
local pivot = modelo:GetPivot()
local comp, alt, larg = size.Z, size.Y, size.X
print(("[Carro] %s: %.2f x %.2f x %.2f studs"):format(modelo.Name, comp, alt, larg))

local base = pivot.Position - Vector3.new(0, size.Y / 2, 0)

-- 1) chassi invisível
local chassi = Instance.new("Part")
chassi.Name = "Chassi"
chassi.Size = Vector3.new(larg * 0.92, math.max(0.6, alt * 0.35), comp * 0.9)
chassi.CFrame = CFrame.new(base + Vector3.new(0, alt * 0.42, 0))
chassi.Transparency = 1
chassi.Anchored = false
chassi.CanCollide = true
chassi.Material = Enum.Material.Metal
chassi.CustomPhysicalProperties = PhysicalProperties.new(1.6, 0.4, 0.6)
chassi.Parent = modelo

-- 2) carroceria: visual puro, sem colisão e sem massa
local soldados = 0
for _, d in ipairs(modelo:GetDescendants()) do
	if d:IsA("MeshPart") or (d:IsA("BasePart") and d ~= chassi) then
		d.CanCollide = false
		d.Massless = true
		d.Anchored = false
		d.CastShadow = true
		weld(d, chassi)
		soldados += 1
	end
end
print(("[Carro] %d peças soldadas ao chassi"):format(soldados))

-- 3) banco do motorista
local seat = Instance.new("VehicleSeat")
seat.Name = "DriverSeat"
seat.Size = Vector3.new(2, 0.6, 2)
seat.CFrame = CFrame.new(base + Vector3.new(0, alt * 0.62, comp * 0.05))
seat.Anchored = false
seat.CanCollide = false
seat.MaxSpeed = 0     -- quem dirige é este script, não a física embutida do seat
seat.Torque = 0
seat.TurnSpeed = 0
seat.Parent = modelo
weld(seat, chassi)

-- 4) rodas
local dz = comp * CONFIG.ENTRE_EIXOS / 2
local dx = larg * CONFIG.BITOLA / 2
local yRod = base.Y + CONFIG.RAIO_RODA * CONFIG.ALTURA_RODA

local rodas = {}
for _, lado in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
	local nome, sinal = lado[1], lado[2]
	local x = dx * sinal

	-- traseira: tração
	local traseira = wheel("WheelRear" .. nome,
		CFrame.new(base + Vector3.new(x, yRod, dz)))
	traseira.Parent = modelo
	local motor = hingeSpin(chassi, traseira, Enum.ActuatorType.Motor)
	motor.MotorMaxTorque = CONFIG.TORQUE_MOTOR
	motor.MotorMaxAcceleration = CONFIG.ACELERACAO
	motor.AngularVelocity = 0
	rodas["motor" .. nome] = { hinge = motor, dir = sinal }

	-- dianteira: knuckle esterça, roda gira livre
	local knuckle = Instance.new("Part")
	knuckle.Name = "KnuckleFront" .. nome
	knuckle.Size = Vector3.new(0.4, 0.4, 0.4)
	knuckle.CFrame = CFrame.new(base + Vector3.new(x, yRod, -dz))
	knuckle.Transparency = 1
	knuckle.Anchored = false
	knuckle.CanCollide = false
	knuckle.Massless = true
	knuckle.Parent = modelo

	local steer = hingeSteer(chassi, knuckle)
	rodas["steer" .. nome] = steer

	local dianteira = wheel("WheelFront" .. nome, knuckle.CFrame)
	dianteira.Parent = modelo
	hingeSpin(knuckle, dianteira, Enum.ActuatorType.None)
end

modelo.PrimaryPart = chassi

---------------------------------------------------------------- DIREÇÃO
-- ThrottleFloat vai de -1 (S) a 1 (W); SteerFloat de -1 (A) a 1 (D).
local spinMax = CONFIG.VELOCIDADE / CONFIG.RAIO_RODA

RunService.Heartbeat:Connect(function()
	local throttle = seat.ThrottleFloat or 0
	local steer = seat.SteerFloat or 0

	-- rodas espelhadas giram em sentidos opostos para o mesmo AngularVelocity
	for _, lado in ipairs({ "Left", "Right" }) do
		local r = rodas["motor" .. lado]
		r.hinge.AngularVelocity = throttle * spinMax * r.dir
	end
	for _, lado in ipairs({ "Left", "Right" }) do
		rodas["steer" .. lado].TargetAngle = steer * CONFIG.ANGULO_MAX
	end
end)

print(("[Carro] %s pronto — sente no banco e use W/A/S/D"):format(modelo.Name))
