import { useEffect, useRef } from 'react';
import { Button } from '../../components/ui/button';
import { ArrowLeft } from 'lucide-react';

interface TrafficControlPageProps {
  onNavigateBack?: () => void;
}

export const TrafficControlPage = ({ onNavigateBack }: TrafficControlPageProps): JSX.Element => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    class MultiLaneTrafficNetwork {
      canvas: HTMLCanvasElement;
      ctx: CanvasRenderingContext2D;
      outerNodes: any[];
      innerNodes: any[];
      edges: any[];
      currentPath: number[];
      sourceNode: number | null;
      destNode: number | null;
      activeTrafficLight: any;
      trafficCycleInterval: any;
      ambulance: any;
      animationFrame: number | null = null;

      constructor(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
        this.canvas = canvas;
        this.ctx = ctx;

        this.outerNodes = []; // junctions
        this.innerNodes = []; // traffic lights (multiple per junction)
        this.edges = [];
        this.currentPath = [];
        this.sourceNode = null;
        this.destNode = null;
        this.activeTrafficLight = null;
        this.trafficCycleInterval = null;

        // Mock ambulance (moves along the path)
        this.ambulance = {
          x: null, y: null, active: false, speed: 1.4, pathIndex: 0, target: null, prevJunction: null
        };

        this.setupEventListeners();
        this.generateRoadNetwork();
        this.animate();
      }

      setupEventListeners() {
        const findPathBtn = document.getElementById('findPathBtn');
        const resetBtn = document.getElementById('resetBtn');
        const sourceSelect = document.getElementById('sourceSelect') as HTMLSelectElement;
        const destSelect = document.getElementById('destSelect') as HTMLSelectElement;

        if (findPathBtn) findPathBtn.addEventListener('click', () => this.findShortestPath());
        if (resetBtn) resetBtn.addEventListener('click', () => this.resetNetwork());
        if (sourceSelect) {
          sourceSelect.addEventListener('change', (e) => {
            this.sourceNode = (e.target as HTMLSelectElement).value ? parseInt((e.target as HTMLSelectElement).value) : null;
            this.updatePath();
          });
        }
        if (destSelect) {
          destSelect.addEventListener('change', (e) => {
            this.destNode = (e.target as HTMLSelectElement).value ? parseInt((e.target as HTMLSelectElement).value) : null;
            this.updatePath();
          });
        }

        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
      }

      generateRoadNetwork() {
        this.outerNodes = [];
        this.innerNodes = [];
        this.edges = [];

        const junctionPositions = [
          {x:150,y:120,label:'City Hospital'},
          {x:350,y:80,label:'Junction B'},
          {x:570,y:110,label:'Junction C'},
          {x:780,y:90,label:'Junction D'},
          {x:980,y:140,label:'General Hospital'},
          {x:180,y:280,label:'Junction F'},
          {x:400,y:250,label:'Junction G'},
          {x:620,y:290,label:'Junction H'},
          {x:840,y:270,label:'Junction I'},
          {x:280,y:450,label:'St Mary Hospital'},
          {x:520,y:480,label:'Junction K'},
          {x:750,y:460,label:'Junction L'}
        ];

        junctionPositions.forEach((pos,i) => {
          this.outerNodes.push({
            id: i, x: pos.x, y: pos.y, label: pos.label.split(' ')[1], fullLabel: pos.label,
            radius: 40, color: '#4299e1', inPath: false, glowIntensity: 0
          });

          const directions = [
            {name: 'North', offsetX: 0, offsetY: -28, angle: 0},
            {name: 'East',  offsetX: 28, offsetY: 0, angle: Math.PI/2},
            {name: 'South', offsetX: 0, offsetY: 28, angle: Math.PI},
            {name: 'West',  offsetX: -28, offsetY: 0, angle: 3*Math.PI/2}
          ];

          directions.forEach((dir, dirIndex) => {
            this.innerNodes.push({
              id: `${i}-${dirIndex}`,
              junctionId: i,
              parentId: i,
              x: pos.x + dir.offsetX,
              y: pos.y + dir.offsetY,
              direction: dir.name,
              label: `${pos.label.split(' ')[1]}-${dir.name}`,
              radius: 8,
              color: '#ff0000', // red default
              isActive: false,
              inPath: false,
              blinkPhase: 0,
              angle: dir.angle
            });
          });
        });

        const roadConnections = [
          [0,1,15],[0,5,12],[1,2,18],[1,6,14],
          [2,3,22],[2,7,16],[3,4,13],[3,8,19],
          [4,8,11],[5,6,17],[5,9,25],[6,7,9],
          [6,9,21],[6,10,28],[7,8,15],[7,10,12],
          [7,11,23],[8,11,16],[9,10,8],[10,11,14],
          [1,5,30],[2,6,26],[3,7,32],[4,11,29]
        ];

        roadConnections.forEach(([from,to,weight]) => {
          this.edges.push({ from, to, weight, inPath:false, opacity:0.7, width:4 });
        });

        this.populateSelects();
      }

      populateSelects() {
        const sourceSelect = document.getElementById('sourceSelect');
        const destSelect = document.getElementById('destSelect');
        if (sourceSelect) {
          sourceSelect.innerHTML = `<option value="">Select Start Junction</option>`;
        }
        if (destSelect) {
          destSelect.innerHTML = `<option value="">Select End Junction</option>`;
        }
        this.outerNodes.forEach(node => {
          if (sourceSelect) {
            sourceSelect.innerHTML += `<option value="${node.id}">${node.fullLabel}</option>`;
          }
          if (destSelect) {
            destSelect.innerHTML += `<option value="${node.id}">${node.fullLabel}</option>`;
          }
        });
      }

      handleMouseMove(e: MouseEvent) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        this.outerNodes.forEach(node => {
          const distance = Math.hypot(x - node.x, y - node.y);
          if (distance <= node.radius) node.glowIntensity = Math.min(node.glowIntensity + 0.1, 1);
          else node.glowIntensity = Math.max(node.glowIntensity - 0.1, 0);
        });
      }

      dijkstra(start: number | null, end: number | null) {
        if (start === null || end === null) return null;
        const distances: { [key: number]: number } = {};
        const previous: { [key: number]: number | null } = {};
        const unvisited = new Set<number>();
        this.outerNodes.forEach(node => { distances[node.id] = Infinity; previous[node.id] = null; unvisited.add(node.id); });
        distances[start] = 0;
        while (unvisited.size > 0) {
          let current: number | null = null; let minDistance = Infinity;
          for (let nodeId of unvisited) {
            if (distances[nodeId] < minDistance) { minDistance = distances[nodeId]; current = nodeId; }
          }
          if (current === null || distances[current] === Infinity) break;
          if (current === end) break;
          unvisited.delete(current);
          this.edges.forEach(edge => {
            let neighbor: number | null = null;
            if (edge.from === current) neighbor = edge.to;
            else if (edge.to === current) neighbor = edge.from;
            if (neighbor !== null && unvisited.has(neighbor)) {
              const alt = distances[current] + edge.weight;
              if (alt < distances[neighbor]) { distances[neighbor] = alt; previous[neighbor] = current; }
            }
          });
        }
        const path: number[] = []; let cur: number | null = end;
        if (previous[cur] === null && cur !== start) {
          if (cur === start) return { path: [start], distance: 0 };
          return null;
        }
        while (cur !== null) { 
          path.unshift(cur); 
          cur = previous[cur];
        }
        return path.length > 0 ? { path, distance: distances[end] } : null;
      }

      findShortestPath() {
        if (this.sourceNode === null || this.destNode === null) {
          const statusEl = document.getElementById('algorithmStatus');
          if (statusEl) statusEl.textContent = 'Please select start and end junctions';
          return;
        }
        if (this.sourceNode === this.destNode) {
          const statusEl = document.getElementById('algorithmStatus');
          if (statusEl) statusEl.textContent = 'Start and end junctions cannot be the same';
          return;
        }

        const statusEl = document.getElementById('algorithmStatus');
        if (statusEl) statusEl.textContent = 'Calculating optimal route...';
        setTimeout(() => {
          const result = this.dijkstra(this.sourceNode, this.destNode);
          if (result) {
            this.currentPath = result.path;
            this.updatePath();
            this.startAmbulanceAlongPath();
            const distanceEl = document.getElementById('totalDistance');
            const pathEl = document.getElementById('pathNodes');
            if (distanceEl) distanceEl.textContent = `${result.distance} minutes`;
            if (pathEl) pathEl.textContent = result.path.map(id => this.outerNodes[id].fullLabel).join(' → ');
            if (statusEl) statusEl.textContent = 'Route found! Traffic control activated.';
            const trafficStatusEl = document.getElementById('trafficStatus');
            if (trafficStatusEl) trafficStatusEl.style.display = 'block';
            this.animatePathDiscovery();
          } else {
            if (statusEl) statusEl.textContent = 'No route found';
          }
        }, 150);
      }

      calculateDirectionOfTravel(fromJunctionId: number, toJunctionId: number) {
        const fromJunction = this.outerNodes[fromJunctionId];
        const toJunction = this.outerNodes[toJunctionId];
        const deltaX = toJunction.x - fromJunction.x;
        const deltaY = toJunction.y - fromJunction.y;
        const angle = Math.atan2(deltaY, deltaX);
        const degrees = (angle * 180 / Math.PI + 360) % 360;
        if (degrees >= 315 || degrees < 45) return 'East';
        else if (degrees >= 45 && degrees < 135) return 'South';
        else if (degrees >= 135 && degrees < 225) return 'West';
        else return 'North';
      }

      getDirectionalTrafficLights() {
        const directionalLights: any[] = [];
        for (let i = 0; i < this.currentPath.length; i++) {
          const currentJunctionId = this.currentPath[i];
          let direction = null;
          if (i < this.currentPath.length - 1) {
            const nextJunctionId = this.currentPath[i + 1];
            direction = this.calculateDirectionOfTravel(currentJunctionId, nextJunctionId);
          } else if (i > 0) {
            const prevJunctionId = this.currentPath[i - 1];
            direction = this.calculateDirectionOfTravel(prevJunctionId, currentJunctionId);
          } else {
            direction = 'North';
          }
          const trafficLight = this.innerNodes.find(light => light.junctionId === currentJunctionId && light.direction === direction);
          if (trafficLight) directionalLights.push({ light: trafficLight, junctionId: currentJunctionId, direction, junctionLabel: this.outerNodes[currentJunctionId].fullLabel });
        }
        return directionalLights;
      }

      collectPathTrafficLights() {
        // This method is kept for compatibility but not used heavily here
        const pathTrafficLights = this.getDirectionalTrafficLights().map(d => d.light.id);
        return pathTrafficLights;
      }

      startAmbulanceAlongPath() {
        if (!this.currentPath || this.currentPath.length === 0) return;
        const startId = this.currentPath[0];
        this.ambulance.x = this.outerNodes[startId].x;
        this.ambulance.y = this.outerNodes[startId].y;
        this.ambulance.active = true;
        this.ambulance.pathIndex = 0;
        this.ambulance.prevJunction = null;
        this.ambulance.target = this.currentPath.length > 1 ? this.currentPath[1] : null;
      }

      activateJunctionForAmbulance(junctionId: number) {
        const idx = this.currentPath.indexOf(junctionId);
        let direction = 'North';
        if (idx !== -1) {
          if (idx < this.currentPath.length - 1) {
            direction = this.calculateDirectionOfTravel(junctionId, this.currentPath[idx + 1]);
          } else if (idx > 0) {
            direction = this.calculateDirectionOfTravel(this.currentPath[idx - 1], junctionId);
          }
        }
        this.innerNodes.forEach(light => {
          if (light.junctionId === junctionId) { light.isActive = false; light.color = '#ff0000'; }
        });
        const directional = this.innerNodes.find(l => l.junctionId === junctionId && l.direction === direction);
        if (directional) { directional.isActive = true; directional.color = '#00ff00'; this.activeTrafficLight = directional; }
        this.updateTrafficLightGrid();
        const activeLightEl = document.getElementById('activeLight');
        if (activeLightEl) {
          activeLightEl.innerHTML = `<span class="active-light">${this.outerNodes[junctionId].fullLabel} - ${direction} Direction - GREEN LIGHT ACTIVE</span>`;
        }
      }

      updateTrafficLightGrid() {
        const lightGrid = document.getElementById('lightGrid');
        if (!lightGrid) return;
        lightGrid.innerHTML = '';
        this.currentPath.forEach(junctionId => {
          const junctionLabel = this.outerNodes[junctionId].fullLabel;
          const junctionLights = this.innerNodes.filter(light => light.junctionId === junctionId);
          const junctionDiv = document.createElement('div');
          junctionDiv.innerHTML = `<strong>${junctionLabel}:</strong>`;
          lightGrid.appendChild(junctionDiv);
          junctionLights.forEach(light => {
            const lightDiv = document.createElement('div');
            lightDiv.className = light.isActive ? 'light-status light-green' : 'light-status light-red';
            lightDiv.textContent = `${light.direction}: ${light.isActive ? 'GREEN (ACTIVE)' : 'RED'}`;
            lightGrid.appendChild(lightDiv);
          });
        });
      }

      animatePathDiscovery() {
        let index = 0;
        const animate = () => {
          if (index < this.currentPath.length) {
            const nodeId = this.currentPath[index];
            this.outerNodes[nodeId].glowIntensity = 1;
            if (index > 0) {
              const prevNodeId = this.currentPath[index - 1];
              const edge = this.edges.find(e => (e.from === prevNodeId && e.to === nodeId) || (e.from === nodeId && e.to === prevNodeId));
              if (edge) { edge.inPath = true; edge.opacity = 1; edge.width = 6; }
            }
            index++; setTimeout(animate, 300);
          }
        };
        animate();
      }

      updatePath() {
        this.outerNodes.forEach(node => { node.inPath = false; node.color = '#4299e1'; });
        this.innerNodes.forEach(light => { light.inPath = false; light.color = '#ff0000'; light.isActive = false; });
        this.edges.forEach(edge => { edge.inPath = false; edge.opacity = 0.7; edge.width = 4; });

        if (this.sourceNode !== null) this.outerNodes[this.sourceNode].color = '#ed8936';
        if (this.destNode !== null) this.outerNodes[this.destNode].color = '#e53e3e';

        this.currentPath.forEach(nodeId => {
          this.outerNodes[nodeId].inPath = true;
          if (nodeId !== this.sourceNode && nodeId !== this.destNode) this.outerNodes[nodeId].color = '#38a169';
          this.innerNodes.forEach(light => { if (light.junctionId === nodeId) light.inPath = true; });
        });

        for (let i = 0; i < this.currentPath.length - 1; i++) {
          const from = this.currentPath[i], to = this.currentPath[i+1];
          const edge = this.edges.find(e => (e.from === from && e.to === to) || (e.from === to && e.to === from));
          if (edge) { edge.inPath = true; edge.opacity = 1; edge.width = 6; }
        }
      }

      resetNetwork() {
        this.currentPath = []; this.sourceNode = null; this.destNode = null; this.activeTrafficLight = null;
        if (this.trafficCycleInterval) clearInterval(this.trafficCycleInterval);
        const sourceSelect = document.getElementById('sourceSelect') as HTMLSelectElement;
        const destSelect = document.getElementById('destSelect') as HTMLSelectElement;
        if (sourceSelect) sourceSelect.value = '';
        if (destSelect) destSelect.value = '';
        const distanceEl = document.getElementById('totalDistance');
        const pathEl = document.getElementById('pathNodes');
        const statusEl = document.getElementById('algorithmStatus');
        const trafficStatusEl = document.getElementById('trafficStatus');
        if (distanceEl) distanceEl.textContent = '-';
        if (pathEl) pathEl.textContent = '-';
        if (statusEl) statusEl.textContent = 'Ready';
        if (trafficStatusEl) trafficStatusEl.style.display = 'none';
        this.ambulance.active = false; this.ambulance.target = null;
        this.updatePath();
      }

      draw() {
        this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);

        // roads
        this.edges.forEach(edge => {
          const fromNode = this.outerNodes[edge.from], toNode = this.outerNodes[edge.to];
          this.ctx.save(); this.ctx.globalAlpha = edge.opacity;
          if (edge.inPath) { this.ctx.strokeStyle = '#ffd700'; this.ctx.shadowColor = '#ffd700'; this.ctx.shadowBlur = 8; }
          else this.ctx.strokeStyle = '#718096';
          this.ctx.lineWidth = edge.width; this.ctx.lineCap = 'round';
          this.ctx.beginPath(); this.ctx.moveTo(fromNode.x, fromNode.y); this.ctx.lineTo(toNode.x, toNode.y); this.ctx.stroke(); this.ctx.restore();

          // travel time labels
          const midX = (fromNode.x + toNode.x)/2, midY = (fromNode.y + toNode.y)/2;
          this.ctx.save(); this.ctx.font = 'bold 11px Arial'; this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
          const text = edge.weight + 'min'; const textWidth = this.ctx.measureText(text).width;
          this.ctx.fillStyle = edge.inPath ? 'rgba(255,215,0,0.9)' : 'rgba(255,255,255,0.9)';
          this.ctx.fillRect(midX - textWidth/2 - 4, midY - 8, textWidth + 8, 16);
          this.ctx.strokeStyle = edge.inPath ? '#ffd700' : '#e2e8f0';
          this.ctx.strokeRect(midX - textWidth/2 - 4, midY - 8, textWidth + 8, 16);
          this.ctx.fillStyle = edge.inPath ? '#b45309' : '#4a5568';
          this.ctx.fillText(text, midX, midY); this.ctx.restore();
        });

        // junctions
        this.outerNodes.forEach(node => {
          this.ctx.save();
          if (node.glowIntensity > 0 || node.inPath) {
            this.ctx.shadowColor = node.color; this.ctx.shadowBlur = 20 + (node.glowIntensity * 15);
          }
          this.ctx.fillStyle = node.color; this.ctx.beginPath(); this.ctx.arc(node.x, node.y, node.radius, 0, Math.PI*2); this.ctx.fill();
          this.ctx.strokeStyle = 'rgba(255,255,255,0.9)'; this.ctx.lineWidth = 4; this.ctx.stroke();
          this.ctx.strokeStyle = 'rgba(0,0,0,0.2)'; this.ctx.lineWidth = 1; this.ctx.stroke();
          this.ctx.restore();

          // label
          this.ctx.save(); this.ctx.fillStyle = 'white'; this.ctx.font = 'bold 16px Arial'; this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
          this.ctx.fillText(node.label, node.x, node.y); this.ctx.restore();
        });

        // traffic lights (only for inPath junctions)
        this.innerNodes.forEach(light => {
          if (!light.inPath) return;
          this.ctx.save();
          if (light.isActive) { this.ctx.shadowColor = light.color; this.ctx.shadowBlur = 20; }
          this.ctx.fillStyle = light.color; this.ctx.beginPath(); this.ctx.arc(light.x, light.y, light.radius, 0, Math.PI*2); this.ctx.fill();
          this.ctx.strokeStyle = light.isActive ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,0.7)';
          this.ctx.lineWidth = 2; this.ctx.stroke(); this.ctx.restore();

          if (light.isActive) {
            light.blinkPhase += 0.15;
            if (Math.sin(light.blinkPhase) > 0.3) {
              this.ctx.save(); this.ctx.fillStyle = 'rgba(255,255,255,0.9)'; this.ctx.beginPath(); this.ctx.arc(light.x, light.y, light.radius - 2, 0, Math.PI*2); this.ctx.fill(); this.ctx.restore();
            }
          }

          // direction arrow
          if (light.isActive) {
            this.ctx.save(); this.ctx.translate(light.x, light.y); this.ctx.rotate(light.angle);
            this.ctx.strokeStyle = 'white'; this.ctx.lineWidth = 2; this.ctx.beginPath();
            this.ctx.moveTo(0, -light.radius + 3); this.ctx.lineTo(-3, -light.radius + 8);
            this.ctx.moveTo(0, -light.radius + 3); this.ctx.lineTo(3, -light.radius + 8); this.ctx.stroke(); this.ctx.restore();
          }

          // small label
          this.ctx.save(); this.ctx.fillStyle = light.isActive ? '#ffffff' : '#4a5568'; this.ctx.font = 'bold 8px Arial'; this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
          let labelX = light.x, labelY = light.y;
          if (light.direction === 'North') labelY -= light.radius + 12;
          if (light.direction === 'South') labelY += light.radius + 12;
          if (light.direction === 'East') labelX += light.radius + 12;
          if (light.direction === 'West') labelX -= light.radius + 12;
          const labelText = light.direction.charAt(0);
          const labelWidth = this.ctx.measureText(labelText).width;
          this.ctx.fillStyle = light.isActive ? 'rgba(0,255,0,0.8)' : 'rgba(255,255,255,0.8)';
          this.ctx.fillRect(labelX - labelWidth/2 - 2, labelY - 6, labelWidth + 4, 12);
          this.ctx.fillStyle = light.isActive ? '#ffffff' : '#2d3748';
          this.ctx.fillText(labelText, labelX, labelY);
          this.ctx.restore();
        });

        // draw ambulance if active
        if (this.ambulance.active && this.ambulance.x !== null) {
          this.ctx.save();
          this.ctx.fillStyle = '#ffcb05';
          this.ctx.beginPath();
          this.ctx.arc(this.ambulance.x, this.ambulance.y, 10, 0, Math.PI*2);
          this.ctx.fill();
          this.ctx.strokeStyle = '#333'; this.ctx.lineWidth = 1; this.ctx.stroke();
          this.ctx.restore();
        }
      }

      stepAmbulance() {
        if (!this.ambulance.active || !this.currentPath || this.currentPath.length === 0) return;

        const idx = this.ambulance.pathIndex;
        const nextIdx = idx + 1;
        if (nextIdx >= this.currentPath.length) {
          this.ambulance.active = false;
          const statusEl = document.getElementById('algorithmStatus');
          if (statusEl) statusEl.textContent = 'Ambulance reached destination';
          return;
        }
        const nextJunctionId = this.currentPath[nextIdx];
        const targetNode = this.outerNodes[nextJunctionId];
        if (!targetNode) return;

        const dx = targetNode.x - this.ambulance.x;
        const dy = targetNode.y - this.ambulance.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) return;
        const vx = (dx / dist) * this.ambulance.speed;
        const vy = (dy / dist) * this.ambulance.speed;
        this.ambulance.x += vx; this.ambulance.y += vy;

        const proximityThreshold = 55;
        if (Math.hypot(this.ambulance.x - targetNode.x, this.ambulance.y - targetNode.y) <= proximityThreshold) {
          this.activateJunctionForAmbulance(nextJunctionId);
        }

        if (Math.hypot(this.ambulance.x - targetNode.x, this.ambulance.y - targetNode.y) < 8) {
          const passedJunctionId = this.currentPath[idx];
          this.innerNodes.forEach(light => { if (light.junctionId === passedJunctionId) { light.isActive = false; light.color = '#ff0000'; } });
          this.ambulance.pathIndex = nextIdx;
          this.ambulance.target = this.currentPath.length > this.ambulance.pathIndex + 1 ? this.currentPath[this.ambulance.pathIndex + 1] : null;
        }
      }

      animate() {
        this.draw();
        this.stepAmbulance();
        this.animationFrame = requestAnimationFrame(() => this.animate());
      }
    }

    const network = new MultiLaneTrafficNetwork(canvas, ctx);

    return () => {
      if (network.animationFrame) {
        cancelAnimationFrame(network.animationFrame);
      }
    };
  }, []);

  return (
    <main className="bg-neutral-950 min-h-screen w-full relative overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between p-6">
        <Button
          onClick={onNavigateBack}
          className="w-12 h-12 bg-neutral-800 hover:bg-neutral-700 rounded-full p-0 border-0"
        >
          <ArrowLeft className="w-6 h-6 text-white" />
        </Button>
        <div className="text-gray-400 text-sm">Traffic Control System</div>
        <div className="w-12"></div>
      </header>

      {/* Main Content */}
      <div className="px-6">
        <div className="bg-neutral-800/80 backdrop-blur-sm border-neutral-700 border rounded-3xl overflow-hidden">
          {/* Header */}
          <div className="p-6 border-b border-neutral-700">
            <h1 className="text-2xl font-bold text-white text-center mb-2">🚦 Multi-Lane Traffic Network</h1>
            <p className="text-gray-400 text-center">Advanced Junction Control System with Multiple Traffic Lights per Junction</p>
          </div>

          {/* Controls */}
          <div className="p-6 border-b border-neutral-700">
            <div className="flex flex-wrap gap-4 items-end">
              <div className="flex flex-col gap-2">
                <label className="text-white font-semibold text-sm">Start Junction:</label>
                <select 
                  id="sourceSelect"
                  className="px-4 py-3 bg-neutral-700 border border-neutral-600 rounded-xl text-white focus:outline-none focus:border-[#f2561f]"
                >
                  <option value="">Select Start</option>
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-white font-semibold text-sm">End Junction:</label>
                <select 
                  id="destSelect"
                  className="px-4 py-3 bg-neutral-700 border border-neutral-600 rounded-xl text-white focus:outline-none focus:border-[#f2561f]"
                >
                  <option value="">Select End</option>
                </select>
              </div>
              <button 
                id="findPathBtn"
                className="px-6 py-3 bg-[#f2561f] hover:bg-[#d94a1a] text-white font-semibold rounded-xl transition-colors"
              >
                🚀 Find Optimal Route
              </button>
              <button 
                id="resetBtn"
                className="px-6 py-3 bg-neutral-600 hover:bg-neutral-500 text-white font-semibold rounded-xl transition-colors"
              >
                🔄 Reset Network
              </button>
            </div>
          </div>

          {/* Canvas */}
          <div className="p-6">
            <canvas 
              ref={canvasRef}
              width={1140} 
              height={600}
              className="w-full max-w-full h-auto border-2 border-neutral-600 rounded-2xl bg-gradient-to-br from-neutral-100 to-neutral-200 cursor-crosshair"
            />
          </div>

          {/* Info Panel */}
          <div className="p-6 bg-gradient-to-br from-neutral-100 to-neutral-200 border-t border-neutral-700">
            <div className="space-y-4">
              <div className="flex justify-between items-center py-2 border-b border-neutral-300">
                <span className="font-semibold text-neutral-800">Total Travel Time:</span>
                <span className="font-medium text-neutral-900" id="totalDistance">-</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-neutral-300">
                <span className="font-semibold text-neutral-800">Route Junctions:</span>
                <span className="font-medium text-neutral-900" id="pathNodes">-</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-neutral-300">
                <span className="font-semibold text-neutral-800">Traffic System Status:</span>
                <span className="font-medium text-neutral-900" id="algorithmStatus">Ready</span>
              </div>

              <div id="trafficStatus" className="hidden bg-gradient-to-br from-green-50 to-green-100 border-2 border-green-300 rounded-xl p-4">
                <h3 className="text-green-800 font-semibold mb-2">🚦 Current Active Traffic Light:</h3>
                <p id="activeLight" className="text-green-700">None</p>
                <div id="junctionDetails" className="mt-3">
                  <h4 className="text-green-800 font-semibold mb-2">Junction Traffic Lights Status:</h4>
                  <div id="lightGrid" className="grid grid-cols-2 gap-2"></div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-blue-500 rounded-full border-2 border-neutral-300"></div>
                  <span>Junction (Multi-Lane)</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-green-500 rounded-full border-2 border-neutral-300"></div>
                  <span>Path Junction</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-orange-500 rounded-full border-2 border-neutral-300"></div>
                  <span>Start Junction</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-red-500 rounded-full border-2 border-neutral-300"></div>
                  <span>End Junction</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-green-400 rounded-full border-2 border-neutral-300"></div>
                  <span>Active Green Light</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-red-400 rounded-full border-2 border-neutral-300"></div>
                  <span>Red Light (Stopped)</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-gray-500 rounded-full border-2 border-neutral-300"></div>
                  <span>Road Connection</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-700">
                  <div className="w-4 h-4 bg-yellow-400 rounded-full border-2 border-neutral-300"></div>
                  <span>Active Route</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
