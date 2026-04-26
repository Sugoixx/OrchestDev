from __future__ import annotations
import json
import os
from dataclasses import dataclass
from typing import Optional

@dataclass
class ModelConfig:
    provider: str  # 'openai', 'anthropic', 'ollama', 'local'
    model_name: str
    tier: str  # 'free', 'normal', 'premium'
    cost_per_1k_input: float
    cost_per_1k_output: float

class ModelRouter:
    """Routes agent tasks to appropriate model tiers based on policy."""
    
    def __init__(self, policy_path: Optional[str] = None):
        self.policy = self._load_policy(policy_path or os.getenv('MODEL_POLICY_PATH', 'model_policy.json'))
    
    def _load_policy(self, path: str) -> dict:
        try:
            with open(path) as f:
                return json.load(f)
        except Exception:
            return {
                "defaultTier": "normal",
                "tierOverrides": {},
                "premiumRequiresJustification": True
            }
    
    def get_model_for_agent(self, agent_type: str, task_priority: str = "normal") -> ModelConfig:
        """Select model configuration for a given agent type."""
        policy = self.policy
        default_tier = policy.get("defaultTier", "normal")
        tier_overrides = policy.get("tierOverrides", {})
        provider_overrides = policy.get("providerOverrides", {})
        model_overrides = policy.get("modelOverrides", {})
        
        tier = tier_overrides.get(agent_type, default_tier)
        provider = provider_overrides.get(agent_type, self._default_provider_for_tier(tier))
        model_name = model_overrides.get(agent_type, self._default_model_for(provider, tier))
        
        costs = self._cost_table().get(provider, {}).get(model_name, {"input": 0.0, "output": 0.0})
        
        return ModelConfig(
            provider=provider,
            model_name=model_name,
            tier=tier,
            cost_per_1k_input=costs["input"],
            cost_per_1k_output=costs["output"]
        )
    
    def _default_provider_for_tier(self, tier: str) -> str:
        if tier == "premium":
            return "anthropic"
        elif tier == "normal":
            return "local"
        else:
            return "local"
    
    def _default_model_for(self, provider: str, tier: str) -> str:
        defaults = {
            "anthropic": {"free": "claude-3-haiku", "normal": "claude-3-sonnet", "premium": "claude-3-opus"},
            "openai": {"free": "gpt-3.5-turbo", "normal": "gpt-4", "premium": "gpt-4-turbo"},
            "ollama": {"free": "llama2:7b", "normal": "codellama:7b", "premium": "codellama:34b"},
            "local": {"free": "local-small", "normal": "local-medium", "premium": "local-large"},
        }
        return defaults.get(provider, {}).get(tier, "local-medium")
    
    def _cost_table(self) -> dict:
        return {
            "anthropic": {
                "claude-3-opus": {"input": 15.0, "output": 75.0},
                "claude-3-sonnet": {"input": 3.0, "output": 15.0},
                "claude-3-haiku": {"input": 0.25, "output": 1.25},
            },
            "openai": {
                "gpt-4": {"input": 10.0, "output": 30.0},
                "gpt-4-turbo": {"input": 10.0, "output": 30.0},
                "gpt-3.5-turbo": {"input": 0.5, "output": 1.5},
            },
        }
