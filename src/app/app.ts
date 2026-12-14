import { Component, signal, computed, viewChild } from '@angular/core';
import { JsonPipe } from '@angular/common';
import {
  FFlowModule,
  FCreateNodeEvent,
  FCreateConnectionEvent,
  EFMarkerType,
  FZoomDirective
} from '@foblex/flow';

export type NodeType = 'subject' | 'action' | 'resource';

export interface PolicyNode {
  id: string;
  type: NodeType;
  selectedValue: string;
  position: { x: number; y: number };
}

export interface PolicyEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  fromPort: string;
  toPort: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FFlowModule, JsonPipe],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  zoomDirective = viewChild(FZoomDirective);

  readonly markerType = EFMarkerType;

  readonly catalog: Record<NodeType, string[]> = {
    subject: ['Admin Role', 'Editor Role', 'Guest User', 'Billing Service'],
    action: ['READ', 'WRITE', 'DELETE', 'APPROVE'],
    resource: ['Users Table', 'Invoices Bucket', 'Analytics API', 'Audit Logs']
  };

  nodes = signal<PolicyNode[]>([]);
  edges = signal<PolicyEdge[]>([]);
  saveNotification = signal<string | null>(null);

  generatedPolicy = computed(() => {
    const actionNode = this.nodes().find(n => n.type === 'action');
    if (!actionNode) {
      return { status: 'Drag Action (Center Circle) onto the grid to start' };
    }

    const subjects = this.edges()
      .filter(e => e.toNodeId === actionNode.id)
      .map(e => this.nodes().find(n => n.id === e.fromNodeId)?.selectedValue)
      .filter(Boolean);

    const resources = this.edges()
      .filter(e => e.fromNodeId === actionNode.id)
      .map(e => this.nodes().find(n => n.id === e.toNodeId)?.selectedValue)
      .filter(Boolean);

    return {
      subjects,
      action: actionNode.selectedValue,
      resources
    };
  });

  onDropFromPalette(event: FCreateNodeEvent) {
    const type = event.data as NodeType;
    const id = crypto.randomUUID();
    const actionNode = this.nodes().find(n => n.type === 'action');

    if (type === 'action' && actionNode) {
      alert('An Action circle is already on the grid. Remove it first to add a new one.');
      return;
    }

    let position = { x: event.rect.x, y: event.rect.y };

    if (actionNode && type === 'subject') {
      const existingSubjects = this.nodes().filter(n => n.type === 'subject').length;
      position = {
        x: actionNode.position.x - 250,
        y: actionNode.position.y - 10 + existingSubjects * 105
      };
    } else if (actionNode && type === 'resource') {
      const existingResources = this.nodes().filter(n => n.type === 'resource').length;
      position = {
        x: actionNode.position.x + 230,
        y: actionNode.position.y - 45 + existingResources * 105
      };
    }

    const newNode: PolicyNode = {
      id,
      type,
      selectedValue: this.catalog[type][0],
      position
    };

    this.nodes.update(list => [...list, newNode]);

    if (actionNode) {
      if (type === 'subject') {
        this.addEdge(newNode.id, actionNode.id);
      } else if (type === 'resource') {
        this.addEdge(actionNode.id, newNode.id);
      }
    }
  }

  onConnect(event: FCreateConnectionEvent) {
    if (!event.fInputId) return;

    const fromNodeId = event.fOutputId.replace('-out', '');
    const toNodeId = event.fInputId.replace('-in', '');

    const sourceNode = this.nodes().find(n => n.id === fromNodeId);
    const targetNode = this.nodes().find(n => n.id === toNodeId);

    if (!sourceNode || !targetNode) return;

    const validSubjectToAction = sourceNode.type === 'subject' && targetNode.type === 'action';
    const validActionToResource = sourceNode.type === 'action' && targetNode.type === 'resource';

    if (!validSubjectToAction && !validActionToResource) return;

    this.addEdge(fromNodeId, toNodeId);
  }

  updateNodeValue(nodeId: string, value: string) {
    this.nodes.update(list =>
      list.map(node => (node.id === nodeId ? { ...node, selectedValue: value } : node))
    );
  }

  removeNode(nodeId: string) {
    this.nodes.update(list => list.filter(n => n.id !== nodeId));
    this.edges.update(list =>
      list.filter(e => e.fromNodeId !== nodeId && e.toNodeId !== nodeId)
    );
  }

  removeEdge(edgeId: string) {
    this.edges.update(list => list.filter(e => e.id !== edgeId));
  }

  clearCanvas() {
    this.nodes.set([]);
    this.edges.set([]);
  }

  saveRule() {
    const policy = this.generatedPolicy();
    localStorage.setItem('saved_policy_rule', JSON.stringify(policy));
    this.saveNotification.set('Rule saved!');
    setTimeout(() => this.saveNotification.set(null), 2500);
  }

  zoomIn() {
    this.zoomDirective()?.zoomIn();
  }

  zoomOut() {
    this.zoomDirective()?.zoomOut();
  }

  resetZoom() {
    this.zoomDirective()?.reset();
  }

  private addEdge(fromNodeId: string, toNodeId: string) {
    const exists = this.edges().some(
      e => e.fromNodeId === fromNodeId && e.toNodeId === toNodeId
    );
    if (exists) return;

    this.edges.update(list => [
      ...list,
      {
        id: crypto.randomUUID(),
        fromNodeId,
        toNodeId,
        fromPort: `${fromNodeId}-out`,
        toPort: `${toNodeId}-in`
      }
    ]);
  }
}
